import { getUncachableStripeClient } from './stripeClient';

/**
 * Creates the ProductIntel Pro subscription product and prices in Stripe.
 *
 * Idempotent — checks for an existing product before creating.
 * Run with: pnpm --filter @workspace/scripts exec tsx src/seed-products.ts
 */
async function createProducts() {
  try {
    const stripe = await getUncachableStripeClient();

    console.log('Creating products and prices in Stripe...');

    const existing = await stripe.products.search({
      query: "name:'ProductIntel Pro' AND active:'true'",
    });

    if (existing.data.length > 0) {
      console.log(`ProductIntel Pro already exists (${existing.data[0].id}). Skipping creation.`);
      const prices = await stripe.prices.list({ product: existing.data[0].id, active: true });
      for (const p of prices.data) {
        console.log(`  price: ${p.id} — ${p.unit_amount} ${p.currency} / ${p.recurring?.interval}`);
      }
      return;
    }

    const product = await stripe.products.create({
      name: 'ProductIntel Pro',
      description:
        'Unlimited AI product analyses, Daily AI Picks, Ads Intelligence, Competitor Analysis, report exports, and priority support.',
      metadata: { plan: 'pro' },
    });
    console.log(`Created product: ${product.name} (${product.id})`);

    const monthly = await stripe.prices.create({
      product: product.id,
      unit_amount: 2900, // $29.00 — keep in sync with PRO_PRICE_USD in planGuard.ts
      currency: 'usd',
      recurring: { interval: 'month' },
      metadata: { plan: 'pro', billing: 'monthly' },
    });
    console.log(`Created monthly price: $29.00/month (${monthly.id})`);

    const yearly = await stripe.prices.create({
      product: product.id,
      unit_amount: 29000, // $290.00/year (~17% off)
      currency: 'usd',
      recurring: { interval: 'year' },
      metadata: { plan: 'pro', billing: 'yearly' },
    });
    console.log(`Created yearly price: $290.00/year (${yearly.id})`);

    console.log('✓ Products and prices created. Webhooks will sync them to the database.');
  } catch (error) {
    console.error('Error creating products:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

createProducts();
