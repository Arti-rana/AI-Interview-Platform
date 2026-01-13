"use client";

import { useEffect, useState } from "react";

export default function Home() {
  const [message, setMessage] = useState("Loading...");
  const [users, setUsers] = useState([]);

  useEffect(() => {
    // 1. Fetch Health Check
    fetch("http://localhost:5000/api/health")
      .then((res) => res.json())
      .then((data) => setMessage(data.message))
      .catch((err) => setMessage("Backend is offline 🔴"));

    // 2. Fetch Users (Database test)
    fetch("http://localhost:5000/api/users")
      .then((res) => res.json())
      .then((data) => setUsers(data));
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-900 text-white p-8">
      <h1 className="text-4xl font-bold mb-8">AI Interview Platform 🚀</h1>

      <div className="bg-gray-800 p-6 rounded-lg shadow-lg w-full max-w-md">
        <h2 className="text-xl font-semibold mb-4">System Status</h2>
        <p className="mb-4">
          Backend:{" "}
          <span
            className={
              message.includes("offline") ? "text-red-500" : "text-green-400"
            }
          >
            {message}
          </span>
        </p>

        <h3 className="text-lg font-semibold border-t border-gray-700 pt-4 mt-4">
          Database Users
        </h3>
        <ul className="mt-2 space-y-2">
          {users.length === 0 ? (
            <li className="text-gray-500 italic">
              No users found (or DB offline)
            </li>
          ) : (
            users.map((user: any) => (
              <li
                key={user.id}
                className="bg-gray-700 p-2 rounded flex justify-between"
              >
                <span>{user.name}</span>
                <span className="text-sm text-gray-400">{user.email}</span>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}
