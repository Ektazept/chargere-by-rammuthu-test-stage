"use client";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { useState } from "react";
import type { Block } from "@/lib/db";
export function Repair({
  branches,
  issues,
  enabled,
}: {
  branches: Block[];
  issues: Block[];
  enabled: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm();
  const [message, set] = useState("");
  if (!enabled)
    return (
      <p>
        Online submissions are unavailable. Please contact a branch directly.
      </p>
    );
  return (
    <form
      className="panel stack"
      onSubmit={handleSubmit(async (_, event) => {
        const data = new FormData(event?.target as HTMLFormElement);
        set("");
        try {
          const res = await fetch("/api/repairs", {
            method: "POST",
            body: data,
          });
          const body = await res.json();
          set(body.message);
          if (res.ok) reset();
        } catch {
          set(
            "Unable to confirm submission. Contact a branch before retrying.",
          );
        }
      })}
    >
      <div className="tiles two">
        {Object.entries({
          name: "Your name",
          phone: "Phone number",
          email: "Email (optional)",
          brand: "Device brand",
          model: "Device model",
        }).map(([k, v]) => (
          <label key={k}>
            {v}
            <input
              {...register(k)}
              required={k !== "email"}
              type={k === "email" ? "email" : "text"}
              maxLength={120}
            />
          </label>
        ))}
        {[branches, issues].map((list, i) => (
          <label key={i}>
            {i ? "Issue category" : "Preferred branch"}
            <select required {...register(i ? "issue" : "branch")}>
              {list.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Contact via
          <select {...register("contact")}>
            <option>Phone</option>
            <option>WhatsApp</option>
            <option>Email</option>
          </select>
        </label>
      </div>
      <label>
        Describe the issue
        <textarea
          required
          minLength={5}
          maxLength={3000}
          {...register("description")}
        />
      </label>
      <label>
        Optional photos · up to 3 JPEG, PNG or WebP files, 4 MB total
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          {...register("photos")}
        />
      </label>
      <input hidden tabIndex={-1} autoComplete="off" {...register("website")} />
      <label>
        <input type="checkbox" required {...register("consent")} /> I agree to
        the store using my details and photos to handle this enquiry.{" "}
        <Link className="accent" href="/policies/privacy">
          Privacy policy
        </Link>
      </label>
      <button disabled={isSubmitting}>
        {isSubmitting ? "Sending…" : "Send enquiry"}
      </button>
      <strong role="status">{message}</strong>
    </form>
  );
}
