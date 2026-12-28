import { expect, test } from "vitest";
import { demoPassword, signInSchema } from "@/lib/sign-in";

test("sign-in input is tidied and checked", () => {
  expect(signInSchema.parse({ email: " Maya@Example.com ", password: " keep spaces " }))
    .toEqual({ email: "maya@example.com", password: " keep spaces " });
  for (const bad of [{ email: "nope", password: "x" }, { email: "a@example.com", password: "" }, { email: null, password: null }]) {
    expect(signInSchema.safeParse(bad).success).toBe(false);
  }
});

test("demo sign-in works only when demo mode is on and a password is set", () => {
  expect(demoPassword({ DEMO_MODE: "true", DEMO_PASSWORD: "secret" })).toBe("secret");
  expect(demoPassword({ DEMO_MODE: "false", DEMO_PASSWORD: "secret" })).toBeUndefined();
  expect(demoPassword({ DEMO_PASSWORD: "secret" })).toBeUndefined();
  expect(demoPassword({ DEMO_MODE: "true" })).toBeUndefined();
});
