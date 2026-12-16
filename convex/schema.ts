import { defineSchema, defineTable } from "convex/server";
import { authTables } from "@convex-dev/auth/server";
import { v } from "convex/values";

export default defineSchema({
  ...authTables,
  // Preserve compatibility with existing user documents that already contain createdAt.
  users: defineTable({
    email: v.optional(v.string()),
    emailVerificationTime: v.optional(v.float64()),
    image: v.optional(v.string()),
    isAnonymous: v.optional(v.boolean()),
    name: v.optional(v.string()),
    phone: v.optional(v.string()),
    phoneVerificationTime: v.optional(v.float64()),
    createdAt: v.optional(v.number())
  }),
  roleRequests: defineTable({
    userId: v.string(),
    requestedRole: v.union(v.literal("seller"), v.literal("delivery_partner")),
    status: v.literal("pending"),
    createdAt: v.number()
  }).index("by_user_role", ["userId", "requestedRole"]),
  products: defineTable({
    sellerId: v.string(),
    sellerName: v.string(),
    title: v.string(),
    description: v.string(),
    priceKsh: v.number(),
    category: v.string(),
    imageStorageId: v.optional(v.id("_storage")),
    createdAt: v.number(),
    updatedAt: v.number()
  }).index("by_created_at", ["createdAt"]).index("by_seller", ["sellerId"])
});
