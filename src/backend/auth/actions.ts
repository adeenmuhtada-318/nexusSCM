"use server";

import { AuthError } from "next-auth";
import { logger } from "@/lib/utils/logger";
import { signIn, signOut } from "./auth";

export interface SignInActionState {
  ok: boolean;
  error: string | null;
}

/**
 * Authenticates via Auth.js v5 credentials provider with `redirect: false` so the HTTP 200 Server Action
 * response commits the `Set-Cookie` session header to the browser before navigating to `/`.
 * This avoids Next.js 15 same-request server-action redirect rendering where `headers().get("cookie")`
 * still holds the pre-login cookies and would bounce back to `/login`.
 */
export async function signInAction(
  _prev: SignInActionState,
  formData: FormData,
): Promise<SignInActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { ok: false, error: "Email and password are required." };
  }
  try {
    await signIn("credentials", { email, password, redirect: false });
    return { ok: true, error: null };
  } catch (err) {
    if (err instanceof AuthError) {
      if (err.type === "CredentialsSignin") {
        return { ok: false, error: "Invalid email, password, or rate limit exceeded." };
      }
      logger.error("auth.signInAction failed", {
        type: err.type,
        message: err.message,
        cause: err.cause?.err instanceof Error ? err.cause.err.message : undefined,
      });
      return { ok: false, error: "Authentication service error. Please verify server and database configuration." };
    }
    throw err;
  }
}

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
