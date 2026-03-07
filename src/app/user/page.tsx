"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface User {
  id: string;
  username: string;
  email: string;
  role: string;
}

export default function UserPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await fetch("/api/auth/me");
      
      if (!response.ok) {
        router.push("/login");
        return;
      }

      const data = await response.json();
      
      // If user is admin, redirect to main dashboard
      if (data.user.role === "admin") {
        router.push("/");
        return;
      }

      setUser(data.user);
      setLoading(false);
    } catch (error) {
      console.error("Auth check failed:", error);
      router.push("/login");
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        <div className="text-white text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8">
      <div className="max-w-4xl mx-auto">
        <Card className="p-8 bg-slate-800/50 backdrop-blur-sm border-slate-700">
          <div className="text-center space-y-6">
            <div>
              <h1 className="text-4xl font-bold text-white mb-2">
                Hello, {user?.username}! 👋
              </h1>
              <p className="text-slate-400 text-lg">
                Welcome to Mission Control
              </p>
            </div>

            <div className="py-8">
              <div className="inline-block p-6 bg-slate-900/50 rounded-lg border border-slate-600">
                <p className="text-slate-300 text-lg">
                  Your account is currently set up as a <span className="font-semibold text-blue-400">User</span>.
                </p>
                <p className="text-slate-400 mt-2">
                  Contact an administrator for access to dashboard features.
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-slate-900/30 rounded-lg border border-slate-700">
                <p className="text-sm text-slate-400">
                  <span className="font-medium text-slate-300">Email:</span> {user?.email}
                </p>
              </div>

              <div className="p-4 bg-slate-900/30 rounded-lg border border-slate-700">
                <p className="text-sm text-slate-400">
                  <span className="font-medium text-slate-300">Role:</span> {user?.role}
                </p>
              </div>
            </div>

            <div className="pt-6">
              <Button
                onClick={handleLogout}
                className="bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-6 rounded-lg transition-colors"
              >
                Logout
              </Button>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
