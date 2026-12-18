import "server-only";
import type { PackageDoc } from "../db/types";

/*
  The packages a new database starts with (npm run seed). Admins change them at /admin/packages.
  The ids are fixed so that seeding again never adds a second copy. To retire one, hide it:
  a deleted default comes back with the next seed.
  Prices here only matter for kind "soon"; the others always show the price from Settings or "Free".
*/
export function defaultPackages(now = new Date()): PackageDoc[] {
  const base = { visible: true, createdAt: now, updatedAt: now };
  return [
    {
      _id: "pk-00000001",
      name: { bn: "বিনামূল্যে রোগ নির্ণয়", en: "Free diagnosis" },
      description: { bn: "পাতার ছবি তুলে রোগের নাম জানুন।", en: "Take a photo of a leaf and learn the disease name." },
      features: [
        { bn: "ধান, আলু ও টমেটোর রোগ", en: "Rice, potato and tomato diseases" },
        { bn: "কতটা নিশ্চিত, তা-ও দেখায়", en: "Shows how sure the result is" },
        { bn: "রোগের লক্ষণ ও যত্নের পরামর্শ", en: "Symptoms and field care advice" },
        { bn: "অনিশ্চিত হলে কৃষিবিদের কাছে পাঠানো যায়", en: "Unsure results can go to an agronomist" },
      ],
      kind: "free",
      price: 0,
      period: "once",
      highlighted: false,
      order: 10,
      ...base,
    },
    {
      _id: "pk-00000002",
      name: { bn: "চিকিৎসার প্রেসক্রিপশন", en: "Treatment prescription" },
      description: { bn: "একটি রোগের জন্য ওষুধ, মাত্রা ও সময়, আপনার ফোনে।", en: "Medicine, dose and timing for one disease, on your phone." },
      features: [
        { bn: "ওষুধের সক্রিয় উপাদান ও প্রতি শতকের মাত্রা", en: "Active ingredient and dose per shotok" },
        { bn: "কখন স্প্রে করবেন, ফসল তোলার কত দিন আগে থামবেন", en: "When to spray and when to stop before harvest" },
        { bn: "SMS-এ আসে, আবার পাঠানো বিনামূল্যে", en: "Sent by SMS, free to send again" },
        { bn: "চিকিৎসার তথ্য এখন ডেমো", en: "Treatment content is demo data for now" },
      ],
      kind: "prescription",
      price: 0,
      period: "once",
      highlighted: true,
      order: 20,
      ...base,
    },
    {
      _id: "pk-00000003",
      name: { bn: "মাসিক রোগের সতর্কবার্তা", en: "Monthly disease alerts" },
      description: { bn: "আপনার এলাকায় রোগ ছড়ালে SMS পাবেন।", en: "Get an SMS when a disease is spreading in your area." },
      features: [
        { bn: "আপনার ফসল ও উপজেলা অনুযায়ী", en: "For your crops and your upazila" },
        { bn: "বাংলালিংক ব্যালেন্স থেকে মাসিক", en: "Paid monthly from your Banglalink balance" },
        { bn: "যেকোনো সময় বন্ধ করা যায়", en: "Stop at any time" },
      ],
      kind: "alerts",
      price: 0,
      period: "month",
      highlighted: false,
      order: 30,
      ...base,
    },
    {
      _id: "pk-00000004",
      name: { bn: "মৌসুম প্যাক", en: "Season pack" },
      description: { bn: "এক মৌসুমের প্রেসক্রিপশন ও সতর্কবার্তা একসাথে।", en: "Prescriptions and alerts for one season, together." },
      features: [
        { bn: "এক ফসলের জন্য ১০টি প্রেসক্রিপশন", en: "10 prescriptions for one crop" },
        { bn: "পুরো মৌসুমে রোগের সতর্কবার্তা", en: "Disease alerts for the whole season" },
        { bn: "এআই ভয়েস এজেন্ট (বেটা)", en: "AI voice agent (beta)" },
      ],
      kind: "soon",
      price: 49,
      period: "season",
      highlighted: false,
      order: 40,
      ...base,
    },
    {
      _id: "pk-00000005",
      name: { bn: "কৃষক দল প্যাক", en: "Farmer group pack" },
      description: { bn: "সমবায় বা কৃষক দলের সবার জন্য একটি প্যাক।", en: "One pack for a cooperative or farmer group." },
      features: [
        { bn: "২০ জন পর্যন্ত কৃষক", en: "Up to 20 farmers" },
        { bn: "মাসে ৬০টি প্রেসক্রিপশন, সবাই মিলে", en: "60 prescriptions a month, shared" },
        { bn: "দলের সবার জন্য সতর্কবার্তা", en: "Alerts for everyone in the group" },
      ],
      kind: "soon",
      price: 199,
      period: "month",
      highlighted: false,
      order: 50,
      ...base,
    },
  ];
}
