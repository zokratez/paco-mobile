import { PACO_API_BASE_URL } from "./api-config";
import { getSupabase } from "./supabase";

export type AccountDeleteErrorCode =
  | "unauthorized"
  | "purge_failed"
  | "auth_delete_failed"
  | "generic";

export class AccountDeleteError extends Error {
  code: AccountDeleteErrorCode;
  status?: number;

  constructor(code: AccountDeleteErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AccountDeleteError";
    this.code = code;
    this.status = status;
  }
}

function accountDeleteErrorCode(code: unknown): AccountDeleteErrorCode {
  if (code === "unauthorized") return "unauthorized";
  if (code === "purge_failed") return "purge_failed";
  if (code === "auth_delete_failed") return "auth_delete_failed";
  return "generic";
}

export function accountDeleteErrorMessage(
  error: unknown,
  locale: "es" | "en",
) {
  const code = error instanceof AccountDeleteError ? error.code : "generic";

  if (code === "unauthorized") {
    return locale === "en"
      ? "Sign in again before deleting your account."
      : "Vuelve a iniciar sesión antes de eliminar tu cuenta.";
  }

  if (code === "purge_failed" || code === "auth_delete_failed") {
    return locale === "en"
      ? "Account deletion did not complete. Nothing was signed out. Contact support so we can finish it safely."
      : "La eliminación no se completó. No cerramos tu sesión. Contacta a soporte para terminarlo con seguridad.";
  }

  return locale === "en"
    ? "Account deletion failed. Try again or contact support."
    : "No se pudo eliminar la cuenta. Inténtalo otra vez o contacta a soporte.";
}

export async function deletePacoAccount() {
  const {
    data: { session },
  } = await getSupabase().auth.getSession();

  if (!session?.access_token) {
    throw new AccountDeleteError("unauthorized", "missing_session", 401);
  }

  const accountUrl = `${PACO_API_BASE_URL}/api/account`;

  console.log("[account-delete] DELETE", accountUrl, "session", Boolean(session.access_token));
  const response = await fetch(accountUrl, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });
  console.log("[account-delete] status", response.status);

  const payload = (await response.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
  };

  if (!response.ok) {
    const code = accountDeleteErrorCode(payload.error);
    throw new AccountDeleteError(
      code,
      payload.message ?? payload.error ?? "account_delete_failed",
      response.status,
    );
  }

  return payload;
}
