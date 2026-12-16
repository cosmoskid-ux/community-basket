import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { v } from "convex/values";

export const currentAccount = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return {
      subject: identity.subject,
      name: identity.name ?? "",
      email: identity.email ?? ""
    };
  }
});

export const requestRole = mutation({
  args: {
    requestedRole: v.union(v.literal("seller"), v.literal("delivery_partner"))
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("You must be signed in.");
    const existing = await ctx.db
      .query("roleRequests")
      .filter((q) =>
        q.and(
          q.eq(q.field("userId"), identity.subject),
          q.eq(q.field("requestedRole"), args.requestedRole)
        )
      )
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("roleRequests", {
      userId: identity.subject,
      requestedRole: args.requestedRole,
      status: "pending",
      createdAt: Date.now()
    });
  }
});