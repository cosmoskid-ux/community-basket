import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

export default defineSchema({
  ...authTables,
  roleRequests: defineTable({
    userId: v.string(),
    requestedRole: v.union(v.literal("seller"), v.literal("delivery_partner")),
    status: v.literal("pending"),
    createdAt: v.number()
  }).index("by_user_role", ["userId", "requestedRole"])
});