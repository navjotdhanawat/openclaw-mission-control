import { NextRequest, NextResponse } from "next/server";
import { verifyToken, JWTPayload } from "./auth";

export interface AuthenticatedRequest extends NextRequest {
  user?: JWTPayload;
}

/**
 * Middleware to verify JWT token from cookies
 */
export async function authenticate(
  request: NextRequest
): Promise<{ user: JWTPayload | null; error: string | null }> {
  const token = request.cookies.get("auth_token")?.value;

  if (!token) {
    return { user: null, error: "No authentication token provided" };
  }

  const user = await verifyToken(token);

  if (!user) {
    return { user: null, error: "Invalid or expired token" };
  }

  return { user, error: null };
}

/**
 * Middleware to check if user has required role
 */
export function requireRole(allowedRoles: string[]) {
  return async (request: NextRequest, user: JWTPayload | null) => {
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!allowedRoles.includes(user.role)) {
      return NextResponse.json(
        { error: "Insufficient permissions" },
        { status: 403 }
      );
    }

    return null; // No error, user is authorized
  };
}

/**
 * Helper to create authenticated API response
 */
export function createAuthResponse(
  data: unknown,
  status: number = 200
): NextResponse {
  return NextResponse.json(data, { status });
}

/**
 * Helper to create error response
 */
export function createErrorResponse(
  error: string,
  status: number = 400
): NextResponse {
  return NextResponse.json({ error }, { status });
}
