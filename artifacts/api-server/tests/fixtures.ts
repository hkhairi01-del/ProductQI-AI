/**
 * TEST DATA ONLY — hand-written fixtures shaped like upstream API
 * responses, used exclusively by unit tests. Never served live, never
 * imported by src/.
 */

// TEST DATA: AliExpress affiliate hotproduct.query envelope shape.
export const ALIEXPRESS_FIXTURE = {
  aliexpress_affiliate_hotproduct_query_response: {
    resp_result: {
      resp_code: 200,
      resp_msg: "success",
      result: {
        total_record_count: 1234,
        products: {
          product: [
            {
              product_id: 1005000000000001,
              product_title: "TEST DATA Portable Blender",
              product_main_image_url: "https://example.invalid/blender.jpg",
              product_detail_url: "https://example.invalid/item/1",
              promotion_link: "https://example.invalid/promo/1",
              target_sale_price: "8.50",
              target_sale_price_currency: "USD",
              evaluate_rate: "95.0%",
              lastest_volume: 3200,
              commission_rate: "9.0%",
              first_level_category_name: "Home",
              second_level_category_name: "Kitchen",
            },
            {
              product_id: "1005000000000002",
              product_title: "TEST DATA LED Strip",
              target_sale_price: 4.2,
              target_sale_price_currency: "USD",
              evaluate_rate: 4.7,
            },
          ],
        },
      },
    },
  },
};

// TEST DATA: eBay Browse item_summary/search shape.
export const EBAY_FIXTURE = {
  total: 5432,
  itemSummaries: [
    {
      itemId: "v1|123456789|0",
      title: "TEST DATA Portable Blender USB",
      price: { value: "24.99", currency: "USD" },
      image: { imageUrl: "https://example.invalid/ebay.jpg" },
      itemWebUrl: "https://example.invalid/ebay/item",
      categories: [{ categoryId: "20668", categoryName: "Small Kitchen Appliances" }],
      seller: { username: "test_seller", feedbackPercentage: "99.1", feedbackScore: 12000 },
    },
  ],
};

// TEST DATA: Etsy findAllListingsActive shape.
export const ETSY_FIXTURE = {
  count: 987,
  results: [
    {
      listing_id: 111222333,
      title: "TEST DATA Handmade Ceramic Mug",
      url: "https://example.invalid/etsy/listing",
      price: { amount: 2599, divisor: 100, currency_code: "USD" },
      num_favorers: 432,
      quantity: 5,
      taxonomy_id: 1234,
      images: [{ url_570xN: "https://example.invalid/etsy.jpg" }],
      shop: { review_average: 4.9, review_count: 210 },
    },
  ],
};

// TEST DATA: Meta Model API chat completion with structured JSON content.
export const MUSE_JSON_FIXTURE = {
  id: "chatcmpl-test",
  object: "chat.completion",
  model: "muse-spark-1.3",
  choices: [
    {
      index: 0,
      message: {
        role: "assistant",
        content: JSON.stringify({
          verdict: "watch",
          confidence: 55,
          reasons: ["TEST DATA reason citing fetched orders"],
          analysis: "TEST DATA analysis.",
          keyRisks: ["TEST DATA risk"],
        }),
      },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
};

// TEST DATA: Meta Model API streamed chat completion chunks (SSE).
export const MUSE_STREAM_FIXTURE =
  'data: {"choices":[{"delta":{"content":"Hello "}}]}\n\n' +
  'data: {"choices":[{"delta":{"content":"from TEST DATA"}}]}\n\n' +
  "data: [DONE]\n\n";
