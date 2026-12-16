import { internalMutationGeneric as internalMutation } from "convex/server";
import { v } from "convex/values";

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({})
    })
  },
  handler: async (ctx) => {
    return await ctx.db.insert("users", {
      name: "",
      createdAt: Date.now()
    });
  }
});
