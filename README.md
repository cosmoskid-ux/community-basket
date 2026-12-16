# Community Basket
**Your neighbourhood, in one basket.**  
Powered by Waynova Digital.

Community Basket is a phone-first neighbourhood marketplace connecting customers with independent local sellers and delivery partners.

## Current foundation
- Animated welcome screen and brand styling.
- Create-account and login interface.
- Supabase Auth client integration (requires a dedicated project and configuration).
- Initial customer home screen.
- Installable PWA manifest and offline app-shell cache.
- Initial Supabase schema for profiles, role applications, shops, products and marketplace image storage.
- Row Level Security enabled for all application tables in the initial schema.

## Run locally
This is a static PWA. Serve the repository root over HTTP (not by opening `index.html` as a file). For example, use any local static web server.

## Connect Supabase
1. Create a **dedicated Community Basket Supabase project**. Do not reuse the Passogram project.
2. Apply `supabase/migrations/202612160001_initial_schema.sql` in the new project's SQL editor.
3. In `config.js`, set:
   - `supabaseUrl`: the new project's API URL.
   - `supabasePublishableKey`: its publishable key.
4. Configure the project's authentication email settings and allowed redirect URLs for the chosen hosting domain.
5. Test sign-up, email confirmation, login, profile creation and role applications.

Only use a publishable key in browser code. **Never put a service-role key or secret key in this repository.**

## Storage
The migration creates a public-read `marketplace-images` bucket for shop/product imagery. Authenticated uploads are restricted to a folder named with the uploader's own user ID. The initial bucket allows JPEG, PNG and WebP files up to 5 MB.

## Security notes
- Customers are the default account type.
- Seller and delivery partner selections create pending role applications; they do not grant elevated access.
- Public shop/product reads are restricted to verified, open shops and available, in-stock products.
- All exposed public tables have Row Level Security enabled.
- Payment processing, order creation, payouts, moderation and role approval must be implemented server-side before a public launch.

## Current status
The first customer-facing foundation is committed. Supabase has **not** yet been provisioned or connected, and no live sign-ups or marketplace transactions are enabled. The app is not deployed yet.
