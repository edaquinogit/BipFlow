from datetime import timedelta
from hashlib import sha256
from urllib.parse import parse_qs, urlparse
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from bipdelivery.api.models import (
    MercadoPagoConnection,
    MercadoPagoOAuthState,
    Store,
    StoreMembership,
)

User = get_user_model()
CONNECTION_URL = "/api/v1/store/current/mercadopago-connection/"
CALLBACK_URL = "/api/v1/payments/mercadopago/callback/"
OAUTH_SETTINGS = {
    "MERCADOPAGO_CLIENT_ID": "test-client-id",
    "MERCADOPAGO_CLIENT_SECRET": "test-client-secret",
    "MERCADOPAGO_REDIRECT_URI": (
        "https://api.example.test/api/v1/payments/mercadopago/callback/"
    ),
}


class MercadoPagoConnectionViewTests(TestCase):
    def setUp(self):
        self.store = Store.get_default()
        self.owner = User.objects.create_user(
            username="store-owner",
            password="pw-12345678",
        )
        self.store.owner = self.owner
        self.store.save(update_fields=["owner"])
        StoreMembership.objects.create(
            store=self.store,
            user=self.owner,
            role=StoreMembership.ROLE_OWNER,
        )
        self.client = APIClient()
        self.client.force_authenticate(
            user=self.owner,
            token={"store_id": self.store.id},
        )

    def test_connection_status_is_safe_and_does_not_expose_tokens(self):
        connection = MercadoPagoConnection(
            store=self.store,
            provider_user_id="provider-user-123",
            expires_at=timezone.now() + timedelta(days=1),
        )
        connection.set_tokens(
            access_token="seller-access-secret",
            refresh_token="seller-refresh-secret",
        )
        connection.save()

        with override_settings(**OAUTH_SETTINGS):
            response = self.client.get(CONNECTION_URL)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["configured"], True)
        self.assertEqual(response.data["connected"], True)
        self.assertNotIn("access_token", response.data)
        self.assertNotIn("refresh_token", response.data)
        self.assertNotIn("provider_user_id", response.data)

    def test_owner_can_start_oauth_and_state_material_is_stored_safely(self):
        with override_settings(**OAUTH_SETTINGS):
            response = self.client.post(CONNECTION_URL)

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["expires_in"], 600)
        query = parse_qs(urlparse(response.data["authorization_url"]).query)
        state = query["state"][0]
        state_record = MercadoPagoOAuthState.objects.get(
            state_digest=sha256(state.encode("utf-8")).hexdigest()
        )
        self.assertNotEqual(state_record.state_digest, state)
        verifier = state_record.get_code_verifier()
        self.assertNotEqual(
            bytes(state_record.encrypted_code_verifier),
            verifier.encode("utf-8"),
        )

    def test_oauth_start_is_disabled_without_application_configuration(self):
        response = self.client.post(CONNECTION_URL)

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.data["code"],
            "mercadopago_oauth_not_configured",
        )
        self.assertFalse(MercadoPagoOAuthState.objects.exists())

    def test_oauth_start_rejects_an_insecure_callback_uri(self):
        with override_settings(
            MERCADOPAGO_CLIENT_ID="test-client-id",
            MERCADOPAGO_CLIENT_SECRET="test-client-secret",
            MERCADOPAGO_REDIRECT_URI="http://api.example.test/callback/",
        ):
            status_response = self.client.get(CONNECTION_URL)
            start_response = self.client.post(CONNECTION_URL)

        self.assertEqual(status_response.data["configured"], False)
        self.assertEqual(start_response.status_code, 503)
        self.assertFalse(MercadoPagoOAuthState.objects.exists())

    def test_only_store_owner_or_staff_can_start_oauth(self):
        manager = User.objects.create_user(
            username="store-manager",
            password="pw-12345678",
        )
        StoreMembership.objects.create(
            store=self.store,
            user=manager,
            role=StoreMembership.ROLE_MANAGER,
        )
        self.client.force_authenticate(
            user=manager,
            token={"store_id": self.store.id},
        )

        with override_settings(**OAUTH_SETTINGS):
            response = self.client.post(CONNECTION_URL)

        self.assertEqual(response.status_code, 403)
        self.assertFalse(MercadoPagoOAuthState.objects.exists())

    @override_settings(**OAUTH_SETTINGS)
    @patch(
        "bipdelivery.api.views.MercadoPagoClient.exchange_authorization_code",
        return_value={
            "access_token": "seller-access-secret",
            "refresh_token": "seller-refresh-secret",
            "user_id": 987654,
            "expires_in": 21600,
        },
    )
    def test_callback_consumes_state_and_encrypts_tokens(self, exchange):
        start = self.client.post(CONNECTION_URL)
        state = parse_qs(urlparse(start.data["authorization_url"]).query)["state"][0]
        state_record = MercadoPagoOAuthState.objects.get(
            state_digest=sha256(state.encode("utf-8")).hexdigest()
        )
        code_verifier = state_record.get_code_verifier()

        response = self.client.get(
            CALLBACK_URL,
            {"code": "one-time-code", "state": state},
        )

        self.assertEqual(response.status_code, 302)
        self.assertIn("mercadopago=connected", response["Location"])
        exchange.assert_called_once()
        self.assertEqual(
            exchange.call_args.kwargs["code_verifier"],
            code_verifier,
        )
        connection = MercadoPagoConnection.objects.get(store=self.store)
        self.assertNotIn(
            b"seller-access-secret",
            bytes(connection.encrypted_access_token),
        )
        self.assertNotIn(
            b"seller-refresh-secret",
            bytes(connection.encrypted_refresh_token),
        )
        self.assertEqual(connection.get_access_token(), "seller-access-secret")
        self.assertEqual(connection.get_refresh_token(), "seller-refresh-secret")
        self.assertEqual(connection.provider_user_id, "987654")
        self.assertFalse(
            MercadoPagoOAuthState.objects.filter(
                state_digest=sha256(state.encode("utf-8")).hexdigest()
            ).exists()
        )

        replay = self.client.get(
            CALLBACK_URL,
            {"code": "one-time-code", "state": state},
        )
        self.assertEqual(replay.status_code, 302)
        self.assertIn("mercadopago=invalid_state", replay["Location"])
        exchange.assert_called_once()

    @override_settings(**OAUTH_SETTINGS)
    @patch(
        "bipdelivery.api.views.MercadoPagoClient.exchange_authorization_code",
        return_value={
            "access_token": "seller-access-secret",
            "refresh_token": "seller-refresh-secret",
            "user_id": "987654",
            "expires_in": 21600,
        },
    )
    def test_callback_requires_owner_authorization_to_remain_valid(self, exchange):
        start = self.client.post(CONNECTION_URL)
        state = parse_qs(urlparse(start.data["authorization_url"]).query)["state"][0]
        self.store.owner = None
        self.store.save(update_fields=["owner"])
        StoreMembership.objects.filter(
            store=self.store,
            user=self.owner,
        ).update(role=StoreMembership.ROLE_MANAGER)

        response = self.client.get(
            CALLBACK_URL,
            {"code": "one-time-code", "state": state},
        )

        self.assertEqual(response.status_code, 302)
        self.assertIn("mercadopago=owner_authorization_required", response["Location"])
        exchange.assert_not_called()
        self.assertFalse(MercadoPagoConnection.objects.filter(store=self.store).exists())

    @override_settings(**OAUTH_SETTINGS)
    @patch(
        "bipdelivery.api.views.MercadoPagoClient.exchange_authorization_code",
        return_value={
            "access_token": "seller-access-secret",
            "refresh_token": "seller-refresh-secret",
            "user_id": "987654",
            "expires_in": 0,
        },
    )
    def test_incomplete_oauth_response_does_not_create_connection(self, exchange):
        start = self.client.post(CONNECTION_URL)
        state = parse_qs(urlparse(start.data["authorization_url"]).query)["state"][0]

        response = self.client.get(
            CALLBACK_URL,
            {"code": "one-time-code", "state": state},
        )

        self.assertEqual(response.status_code, 302)
        self.assertIn("mercadopago=connection_failed", response["Location"])
        exchange.assert_called_once()
        self.assertFalse(MercadoPagoConnection.objects.filter(store=self.store).exists())

    def test_callback_rejects_unknown_state_without_provider_call(self):
        with patch(
            "bipdelivery.api.views.MercadoPagoClient.exchange_authorization_code"
        ) as exchange:
            response = self.client.get(
                CALLBACK_URL,
                {"code": "one-time-code", "state": "not-issued"},
            )

        self.assertEqual(response.status_code, 302)
        self.assertIn("mercadopago=invalid_state", response["Location"])
        exchange.assert_not_called()
