import { NextRequest, NextResponse } from "next/server";
import { authenticate } from "@/lib/middleware";

export async function GET(request: NextRequest) {
  const { user, error } = await authenticate(request);

  if (error || !user) {
    return NextResponse.json(
      { error: error || "Not authenticated" },
      { status: 401 }
    );
  }

  return NextResponse.json(
    {
      user: {
        id: user.userId,
        username: user.username,
        email: user.email,
        role: user.role,
      },
    },
    { status: 200 }
  );
}
