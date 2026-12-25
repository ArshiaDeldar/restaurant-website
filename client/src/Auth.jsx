import { useState } from "react";
import { api } from "./api.js";

export default function Auth({ onSignIn }) {
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      onSignIn(
        await api("/auth/" + (joining ? "register" : "login"), {
          body: Object.fromEntries(new FormData(e.target)),
        }),
      );
    } catch (x) {
      setError(x.message);
    }
  };
  return (
    <form className="card" onSubmit={submit}>
      <h1>{joining ? "Create an account" : "Sign in"}</h1>
      <p>You need an account to order or book a table.</p>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {joining && (
        <>
          <label>
            Name
            <input name="name" autoComplete="name" required />
          </label>
          <label>
            Phone
            <input name="phone" type="tel" autoComplete="tel" required />
          </label>
        </>
      )}
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          minLength="8"
          maxLength="100"
          autoComplete={joining ? "new-password" : "current-password"}
          required
        />
      </label>
      <button>{joining ? "Create account" : "Sign in"}</button>
      <button
        type="button"
        onClick={() => {
          setJoining(!joining);
          setError("");
        }}
      >
        {joining ? "I already have an account" : "New here? Create an account"}
      </button>
    </form>
  );
}
