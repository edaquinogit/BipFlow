"""HTTP client primitives for the Mercado Pago Checkout Pro integration.

This module is deliberately not wired into checkout yet. It provides the
OAuth, Checkout Pro Orders, and webhook-signature pieces for later integration;
tests inject a transport and never contact Mercado Pago.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
from dataclasses import dataclass
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urljoin, urlparse
from urllib.request import Request, urlopen

API_BASE_URL = "https://api.mercadopago.com/"
AUTHORIZATION_URL = "https://auth.mercadopago.com/authorization"
DEFAULT_TIMEOUT_SECONDS = 10


class MercadoPagoAPIError(Exception):
    """A sanitized Mercado Pago API or transport failure."""

    def __init__(
        self,
        message: str,
        *,
        status_code: int | None = None,
        provider_code: str | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.provider_code = provider_code


@dataclass(frozen=True)
class MercadoPagoOAuthChallenge:
    authorization_url: str
    code_verifier: str


Transport = Callable[[Request, int], tuple[int, bytes]]


def _urlopen_transport(request: Request, timeout: int) -> tuple[int, bytes]:
    with urlopen(request, timeout=timeout) as response:
        return response.status, response.read()


def build_oauth_challenge(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
) -> MercadoPagoOAuthChallenge:
    """Build an OAuth authorization URL with an S256 PKCE challenge."""
    if not client_id.strip() or not redirect_uri.strip() or not state.strip():
        raise ValueError("Mercado Pago OAuth client, redirect URI, and state are required.")

    code_verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(
        hashlib.sha256(code_verifier.encode("ascii")).digest()
    ).rstrip(b"=").decode("ascii")
    query = urlencode(
        {
            "client_id": client_id.strip(),
            "response_type": "code",
            "platform_id": "mp",
            "redirect_uri": redirect_uri.strip(),
            "state": state.strip(),
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )
    return MercadoPagoOAuthChallenge(
        authorization_url=f"{AUTHORIZATION_URL}?{query}",
        code_verifier=code_verifier,
    )


class MercadoPagoClient:
    """Small dependency-free client for the provider's server-side APIs."""

    def __init__(
        self,
        *,
        access_token: str = "",
        client_id: str = "",
        client_secret: str = "",
        base_url: str = API_BASE_URL,
        timeout: int = DEFAULT_TIMEOUT_SECONDS,
        transport: Transport | None = None,
    ) -> None:
        if timeout <= 0:
            raise ValueError("Mercado Pago request timeout must be positive.")
        self.access_token = access_token.strip()
        self.client_id = client_id.strip()
        self.client_secret = client_secret.strip()
        self.base_url = base_url.rstrip("/") + "/"
        self.timeout = timeout
        self.transport = transport or _urlopen_transport

    def exchange_authorization_code(
        self,
        *,
        code: str,
        redirect_uri: str,
        code_verifier: str,
    ) -> dict[str, Any]:
        """Exchange a single-use OAuth code for a seller's tokens."""
        self._require_app_credentials()
        if not code.strip() or not redirect_uri.strip() or not code_verifier.strip():
            raise ValueError("Mercado Pago OAuth code, redirect URI, and verifier are required.")
        return self._request(
            "POST",
            "oauth/token",
            form={
                "grant_type": "authorization_code",
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "code": code.strip(),
                "redirect_uri": redirect_uri.strip(),
                "code_verifier": code_verifier.strip(),
            },
        )

    def refresh_access_token(self, *, refresh_token: str) -> dict[str, Any]:
        """Refresh an OAuth access token for a connected seller."""
        self._require_app_credentials()
        if not refresh_token.strip():
            raise ValueError("Mercado Pago refresh token is required.")
        return self._request(
            "POST",
            "oauth/token",
            form={
                "grant_type": "refresh_token",
                "client_id": self.client_id,
                "client_secret": self.client_secret,
                "refresh_token": refresh_token.strip(),
            },
        )

    def create_checkout_order(
        self,
        *,
        payload: dict[str, Any],
        idempotency_key: str,
    ) -> dict[str, Any]:
        """Create a Checkout Pro order using the seller's access token."""
        self._require_access_token()
        if not idempotency_key.strip():
            raise ValueError("Mercado Pago idempotency key is required.")
        response = self._request(
            "POST",
            "v1/orders",
            payload=payload,
            headers={"X-Idempotency-Key": idempotency_key.strip()},
            authenticated=True,
        )
        if not response.get("id") or not self._is_checkout_url(response.get("checkout_url")):
            raise MercadoPagoAPIError(
                "Mercado Pago returned an incomplete checkout order response."
            )
        return response

    def get_order(self, *, order_id: str) -> dict[str, Any]:
        """Retrieve an order from Mercado Pago for authoritative status checks."""
        self._require_access_token()
        if not order_id.strip():
            raise ValueError("Mercado Pago order ID is required.")
        return self._request(
            "GET",
            f"v1/orders/{quote(order_id.strip(), safe='')}",
            authenticated=True,
        )

    def _request(
        self,
        method: str,
        path: str,
        *,
        payload: dict[str, Any] | None = None,
        form: dict[str, str] | None = None,
        headers: dict[str, str] | None = None,
        authenticated: bool = False,
    ) -> dict[str, Any]:
        request_headers = {"Accept": "application/json"}
        request_headers.update(headers or {})
        body = None
        if form is not None:
            body = urlencode(form).encode("utf-8")
            request_headers["Content-Type"] = "application/x-www-form-urlencoded"
        elif payload is not None:
            body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
            request_headers["Content-Type"] = "application/json"
        if authenticated:
            request_headers["Authorization"] = f"Bearer {self.access_token}"

        request = Request(
            urljoin(self.base_url, path),
            data=body,
            headers=request_headers,
            method=method,
        )
        try:
            status_code, response_body = self.transport(request, self.timeout)
        except HTTPError as error:
            status_code = error.code
            response_body = error.read()
        except URLError as error:
            raise MercadoPagoAPIError("Could not reach Mercado Pago.") from error
        except TimeoutError as error:
            raise MercadoPagoAPIError("Mercado Pago request timed out.") from error

        try:
            response_data = json.loads(response_body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise MercadoPagoAPIError(
                "Mercado Pago returned an invalid response.",
                status_code=status_code,
            ) from error

        if not isinstance(response_data, dict):
            raise MercadoPagoAPIError(
                "Mercado Pago returned an invalid response.",
                status_code=status_code,
            )
        if not 200 <= status_code < 300:
            provider_code = response_data.get("code")
            raise MercadoPagoAPIError(
                "Mercado Pago rejected the request.",
                status_code=status_code,
                provider_code=str(provider_code) if provider_code is not None else None,
            )
        return response_data

    def _require_app_credentials(self) -> None:
        if not self.client_id or not self.client_secret:
            raise ValueError("Mercado Pago application credentials are not configured.")

    def _require_access_token(self) -> None:
        if not self.access_token:
            raise ValueError("Mercado Pago seller access token is not configured.")

    @staticmethod
    def _is_checkout_url(value: Any) -> bool:
        if not isinstance(value, str):
            return False
        parsed = urlparse(value)
        hostname = (parsed.hostname or "").lower()
        return (
            parsed.scheme == "https"
            and (
                hostname == "mercadopago.com.br"
                or hostname.endswith(".mercadopago.com.br")
            )
        )


def verify_webhook_signature(
    *,
    secret: str,
    signature_header: str,
    request_id: str,
    data_id: str,
) -> bool:
    """Verify Mercado Pago's HMAC-SHA256 webhook signature."""
    if not secret or not request_id or not data_id:
        return False

    signature_parts: dict[str, list[str]] = {}
    for part in signature_header.split(","):
        key, separator, value = part.strip().partition("=")
        if separator:
            signature_parts.setdefault(key, []).append(value)

    timestamps = signature_parts.get("ts", [])
    signatures = signature_parts.get("v1", [])
    if not timestamps or not signatures:
        return False

    manifest = f"id:{data_id.lower()};request-id:{request_id};ts:{timestamps[0]};"
    expected = hmac.new(
        secret.encode("utf-8"),
        manifest.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return any(hmac.compare_digest(expected, candidate) for candidate in signatures)
