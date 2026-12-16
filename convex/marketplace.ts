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

export const listProducts = query({
  args: {},
  handler: async (ctx) => {
    const products = await ctx.db.query("products").withIndex("by_created_at").order("desc").take(100);
    return await Promise.all(products.map(async (product) => ({
      ...product,
      imageUrl: product.imageStorageId ? await ctx.storage.getUrl(product.imageStorageId) : null
    })));
  }
});

export const generateProductUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("You must be signed in to upload a product photo.");
    return await ctx.storage.generateUploadUrl();
  }
});

export const createProduct = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    priceKsh: v.number(),
    category: v.string(),
    imageStorageId: v.optional(v.id("_storage"))
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("You must be signed in to list a product.");
    const title = args.title.trim();
    const description = args.description.trim();
    const category = args.category.trim();
    if (title.length < 2 || title.length > 70) throw new Error("Product name must be 2–70 characters.");
    if (description.length > 500) throw new Error("Description must be 500 characters or fewer.");
    if (!Number.isFinite(args.priceKsh) || args.priceKsh <= 0 || args.priceKsh > 10000000) {
      throw new Error("Enter a valid price in Kenyan shillings.");
    }
    if (!category || category.length > 40) throw new Error("Choose a product category.");
    return await ctx.db.insert("products", {
      sellerId: identity.subject,
      sellerName: identity.name?.trim() || "Community seller",
      title,
      description,
      priceKsh: args.priceKsh,
      category,
      imageStorageId: args.imageStorageId,
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
  }
});

export const deleteProduct = mutation({
  args: { productId: v.id("products") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("You must be signed in.");
    const product = await ctx.db.get(args.productId);
    if (!product) throw new Error("This listing no longer exists.");
    if (product.sellerId !== identity.subject) throw new Error("You can only remove your own listings.");
    if (product.imageStorageId) await ctx.storage.delete(product.imageStorageId);
    await ctx.db.delete(args.productId);
    return true;
  }
});
