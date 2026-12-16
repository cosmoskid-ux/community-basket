import { mutationGeneric as mutation, queryGeneric as query } from "convex/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { components } from "./_generated/api";
import { v } from "convex/values";

export const currentAccount = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const user = await ctx.db.get(userId);
    if (!user) return null;
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    return {
      id: user._id,
      name: user.name ?? "",
      username: username ?? ""
    };
  }
});

export const updateProfile = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("You must be signed in.");
    await ctx.db.patch(userId, { name: args.name.trim() });
  }
});

export const requestRole = mutation({
  args: {
    requestedRole: v.union(v.literal("seller"), v.literal("delivery_partner"))
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("You must be signed in.");
    const existing = await ctx.db
      .query("roleRequests")
      .withIndex("by_user_role", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("requestedRole"), args.requestedRole))
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("roleRequests", {
      userId,
      requestedRole: args.requestedRole,
      status: "pending",
      createdAt: Date.now()
    });
  }
});
