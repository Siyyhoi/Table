"use client";

import Login from "../compunets/login";

export default function LoginPage() {
  // Provide minimal callbacks required by the Login component
  const setIsRegister = (value: boolean) => {
    // no-op or you can route to a register page in future
  };

  const onLoginSuccess = (user: { username: string; token?: string }) => {
    // minimal success handler; you can redirect or update app state here
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("user", JSON.stringify({ username: user.username }));
      }
    } catch (e) {
      // ignore
    }
  };

  const setIsOpen = (value: boolean) => {
    // no-op for page-based login
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
      <Login setIsRegister={setIsRegister} onLoginSuccess={onLoginSuccess} setIsOpen={setIsOpen} />
    </div>
  );
}
