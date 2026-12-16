import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    createdAt: v.number()
  }),
  roleRequests: defineTable({
    userId: v.id("users"),
    requestedRole: v.union(v.literal("seller"), v.literal("delivery_partner")),
    status: v.literal("pending"),
    createdAt: v.number()
  }).index("by_user_role", ["userId", "requestedRole"])
});
