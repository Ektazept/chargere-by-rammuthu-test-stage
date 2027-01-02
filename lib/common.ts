export const availability = [
  "In Stock",
  "Limited Stock",
  "Out of Stock",
  "Enquire for Availability",
];
export const conditions = ["Brand New", "Used", "Refurbished", "Open Box"];
export const statuses = [
  "New",
  "Contacted",
  "Diagnosing",
  "Quotation Sent",
  "Approved",
  "In Progress",
  "Ready for Collection",
  "Completed",
  "Cancelled",
];
export const label = (key: string) =>
  key.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const number = (phone: string) =>
  phone.replace(/\D/g, "").replace(/^0/, "94");
export const chat = (phone: string, topic = "your products") =>
  phone
    ? "https://wa.me/" +
      number(phone) +
      "?text=" +
      encodeURIComponent(
        "Hello The චාජරේ, I’m interested in " +
          topic +
          ". Could you please share the latest details, pricing and availability?",
      )
    : "/contact";
export const money = (n: number) =>
  n == null ? "Ask for price" : "LKR " + Number(n).toLocaleString("en-US");
