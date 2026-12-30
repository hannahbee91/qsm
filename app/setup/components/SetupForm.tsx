"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import { validatePasswordRequirements, PasswordValidationResult } from "@/lib/password-utils";
import { PasswordRequirements } from "@/components/PasswordRequirements";

export default function SetupForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordValidation, setPasswordValidation] = useState<PasswordValidationResult>(
    validatePasswordRequirements("")
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPasswordValidation(validatePasswordRequirements(password));
  }, [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!passwordValidation.isValid) {
      setError("Please ensure your password meets all requirements.");
      return;
    }

    setLoading(true);
    const trimmedEmail = email.trim().toLowerCase();

    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: trimmedEmail, password }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to create admin");
      }

      // Automatically sign them in
      const signInRes = await signIn("credentials", {
        redirect: false,
        email: trimmedEmail,
        password,
      });

      if (signInRes?.error) {
        throw new Error(signInRes.error);
      }

      window.location.href = "/admin";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create admin");
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && <div className="mb-4 text-center" style={{ color: "var(--color-error)" }}>{error}</div>}

      <div className="form-group">
        <label className="form-label">Full Name</label>
        <input
          type="text"
          className="form-input"
          value={name}
          onChange={e => setName(e.target.value)}
          required
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <label className="form-label">Admin Email</label>
        <input
          type="email"
          className="form-input"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          disabled={loading}
        />
      </div>

      <div className="form-group">
        <label className="form-label">Password</label>
        <input
          type="password"
          className="form-input"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          disabled={loading}
        />
        <PasswordRequirements validation={passwordValidation} show={password.length > 0} />
      </div>

      <button type="submit" className="btn btn-primary mt-2" style={{ width: "100%" }} disabled={loading || !passwordValidation.isValid}>
        {loading ? "Creating..." : "Create Admin Account"}
      </button>
    </form>
  );
}
