import base64
import hashlib
import hmac
import io
import json
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlparse

import pytest

from bipdelivery.api.mercadopago import (
    MercadoPagoAPIError,
    MercadoPagoClient,
    build_oauth_challenge,
    verify_webhook_signature,
)


def test_oauth_challenge_uses_s256_pkce_and_static_redirect_uri():
    challenge = build_oauth_challenge(
        client_id="app-123",
        redirect_uri="https://api.example.test/api/v1/payments/mercadopago/callback/",
        state="signed-state",
    )
    query = parse_qs(urlparse(challenge.authorization_url).query)

    assert query["client_id"] == ["app-123"]
    assert query["response_type"] == ["code"]
    assert query["platform_id"] == ["mp"]
    assert query["redirect_uri"] == [
        "https://api.example.test/api/v1/payments/mercadopago/callback/"
    ]
    assert query["state"] == ["signed-state"]
    assert query["code_challenge_method"] == ["S256"]
    expected = base64.urlsafe_b64encode(
        hashlib.sha256(challenge.code_verifier.encode("ascii")).digest()
    ).rstrip(b"=").decode("ascii")
    assert query["code_challenge"] == [expected]


def test_oauth_challenge_requires_app_and_callback_values():
    with pytest.raises(ValueError):
        build_oauth_challenge(client_id="", redirect_uri="https://example.test", state="x")


def test_exchange_authorization_code_sends_form_encoded_pkce_data():
    captured = {}

    def transport(request, timeout):
        captured["request"] = request
        captured["timeout"] = timeout
        return 200, b'{"access_token":"test-access","refresh_token":"test-refresh"}'

    client = MercadoPagoClient(
        client_id="app-123",
        client_secret="app-secret",
        transport=transport,
    )
    response = client.exchange_authorization_code(
        code="one-time-code",
        redirect_uri="https://api.example.test/callback/",
        code_verifier="pkce-verifier",
    )

    request = captured["request"]
    form = parse_qs(request.data.decode("utf-8"))
    assert request.full_url == "https://api.mercadopago.com/oauth/token"
    assert request.get_method() == "POST"
    assert request.get_header("Content-type") == "application/x-www-form-urlencoded"
    assert form["grant_type"] == ["authorization_code"]
    assert form["client_id"] == ["app-123"]
    assert form["client_secret"] == ["app-secret"]
    assert form["code"] == ["one-time-code"]
    assert form["code_verifier"] == ["pkce-verifier"]
    assert captured["timeout"] == 10
    assert response["access_token"] == "test-access"


def test_checkout_order_sends_seller_token_and_idempotency_key():
    captured = {}

    def transport(request, timeout):
        captured["request"] = request
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        return (
            201,
            b'{"id":"order-1","checkout_url":"https://www.mercadopago.com.br/checkout/v1/redirect"}',
        )

    client = MercadoPagoClient(access_token="seller-token", transport=transport)
    response = client.create_checkout_order(
        payload={"type": "online", "total_amount": "12.50"},
        idempotency_key="order-idempotency-key",
    )

    request = captured["request"]
    assert request.full_url == "https://api.mercadopago.com/v1/orders"
    assert request.get_method() == "POST"
    assert request.get_header("Authorization") == "Bearer seller-token"
    assert request.get_header("X-idempotency-key") == "order-idempotency-key"
    assert captured["payload"] == {"type": "online", "total_amount": "12.50"}
    assert response["id"] == "order-1"


@pytest.mark.parametrize(
    "checkout_url",
    [
        "http://www.mercadopago.com.br/checkout",
        "https://mercadopago.com.br.attacker.test/checkout",
        "https://attacker.test/checkout",
    ],
)
def test_checkout_order_rejects_non_provider_checkout_urls(checkout_url):
    def transport(request, timeout):
        return 200, json.dumps({"id": "order-1", "checkout_url": checkout_url}).encode()

    client = MercadoPagoClient(access_token="seller-token", transport=transport)

    with pytest.raises(MercadoPagoAPIError, match="incomplete checkout"):
        client.create_checkout_order(
            payload={"type": "online"},
            idempotency_key="order-idempotency-key",
        )


def test_get_order_quotes_path_segment_and_uses_bearer_token():
    captured = {}

    def transport(request, timeout):
        captured["request"] = request
        return 200, b'{"id":"order%2F1","status":"created"}'

    client = MercadoPagoClient(access_token="seller-token", transport=transport)
    client.get_order(order_id="order/1")

    assert captured["request"].full_url == "https://api.mercadopago.com/v1/orders/order%2F1"
    assert captured["request"].get_header("Authorization") == "Bearer seller-token"


def test_provider_http_errors_are_sanitized():
    def transport(request, timeout):
        raise HTTPError(
            request.full_url,
            401,
            "Unauthorized",
            hdrs=None,
            fp=io.BytesIO(b'{"code":"invalid_token","access_token":"secret"}'),
        )

    client = MercadoPagoClient(access_token="seller-token", transport=transport)

    with pytest.raises(MercadoPagoAPIError) as error:
        client.get_order(order_id="order-1")

    assert error.value.status_code == 401
    assert error.value.provider_code == "invalid_token"
    assert "secret" not in str(error.value)


def test_webhook_signature_verification_matches_provider_manifest():
    secret = "webhook-secret"
    request_id = "request-123"
    data_id = "ORDER-ABC"
    timestamp = "1704908010"
    manifest = f"id:{data_id.lower()};request-id:{request_id};ts:{timestamp};"
    digest = hmac.new(secret.encode(), manifest.encode(), hashlib.sha256).hexdigest()

    assert verify_webhook_signature(
        secret=secret,
        signature_header=f"ts={timestamp},v1={digest}",
        request_id=request_id,
        data_id=data_id,
    )
    assert not verify_webhook_signature(
        secret=secret,
        signature_header=f"ts={timestamp},v1={digest}",
        request_id="different-request",
        data_id=data_id,
    )


def test_webhook_signature_rejects_missing_or_malformed_headers():
    assert not verify_webhook_signature(
        secret="secret",
        signature_header="",
        request_id="request-1",
        data_id="order-1",
    )
    assert not verify_webhook_signature(
        secret="secret",
        signature_header="ts=1,v1=wrong",
        request_id="",
        data_id="order-1",
    )


def test_client_refuses_provider_calls_without_required_credentials():
    client = MercadoPagoClient()

    with pytest.raises(ValueError, match="seller access token"):
        client.get_order(order_id="order-1")

    with pytest.raises(ValueError, match="application credentials"):
        client.refresh_access_token(refresh_token="refresh")
