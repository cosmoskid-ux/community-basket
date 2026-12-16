"use node";

import sodium from "libsodium-wrappers-sumo";
import { action } from "./_generated/server";

/**
 * Isolated, non-production proof only.
 * Generates an ephemeral random test password, hashes it with libsodium's
 * Argon2id password-hashing API, verifies it, and rejects a wrong password.
 * No credentials or password hashes are persisted or returned.
 */
export const run = action({
  args: {},
  handler: async () => {
    await sodium.ready;

    const startedAt = Date.now();
    const randomBytes = sodium.randombytes_buf(32);
    const testPassword = sodium.to_hex(randomBytes);
    sodium.memzero(randomBytes);

    const hash = sodium.crypto_pwhash_str(
      testPassword,
      sodium.crypto_pwhash_OPSLIMIT_INTERACTIVE,
      sodium.crypto_pwhash_MEMLIMIT_INTERACTIVE,
    );

    const validPasswordAccepted = sodium.crypto_pwhash_str_verify(hash, testPassword);
    const wrongPasswordRejected = !sodium.crypto_pwhash_str_verify(hash, `${testPassword}-wrong`);
    const argon2idFormatConfirmed = hash.startsWith("$argon2id$");

    const passed =
      validPasswordAccepted && wrongPasswordRejected && argon2idFormatConfirmed;

    if (!passed) {
      throw new Error("Argon2id proof failed one or more verification checks.");
    }

    return {
      passed,
      validPasswordAccepted,
      wrongPasswordRejected,
      argon2idFormatConfirmed,
      elapsedMs: Date.now() - startedAt,
      runtime: "Convex Node.js action",
      algorithm: "Argon2id via libsodium",
      persistedCredentials: false,
    };
  },
});
