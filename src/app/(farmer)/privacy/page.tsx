"use client";

import { PageHeader } from "@/components/farmer/Shell";
import { useT } from "@/lib/i18n";

export default function PrivacyPage() {
  const { t } = useT();
  const sections = [
    {
      h: t("আপনার নম্বর", "Your number"),
      p: t(
        "আপনার মোবাইল নম্বর রাখা হয় শুধু SMS পাঠানো ও বিলের জন্য। লগ, রিপোর্ট ও কর্মীদের পর্দায় নম্বর মাস্ক করা থাকে (যেমন ০১৯••••৫৬৭৮); আমাদের কর্মীরা পুরো নম্বর দেখতে পান না।",
        "Your mobile number is kept only for sending SMS and billing. In logs, reports and staff screens it is masked (e.g. 019••••5678); our staff never see the full number.",
      ),
    },
    {
      h: t("জাতীয় পরিচয়পত্র (NID)", "National ID (NID)"),
      p: t(
        "অ্যাকাউন্ট খোলার সময় আপনার নাম, NID নম্বর ও জন্ম তারিখ নেওয়া হয় শুধু পরিচয় যাচাইয়ের জন্য। NID নম্বর ও জন্ম তারিখ এনক্রিপ্ট করে রাখা হয়।",
        "When you create an account we take your name, NID number and birth date, only to check your identity. The NID number and birth date are stored encrypted.",
      ),
    },
    {
      h: t("পাতার ছবি", "Leaf photos"),
      p: t(
        "পাতার ছবি Google-এর AI (Gemini) দিয়ে পরীক্ষা করা হয়। ১৮০ দিন রাখা হয় শুধু আপনি অনুমতি দিলে, কাঠঠোকরাকে আরও ভালো শেখাতে; অনুমতি না দিলে অভিযোগ মেটানোর জন্য ৭ দিন রেখে মুছে ফেলা হয়। পাঠানোর আগেই ফোনে ছবি থেকে অবস্থান ও ফোনের তথ্য (EXIF) মুছে ফেলা হয়।",
        "Leaf photos are checked by Google's AI (Gemini). They are kept for 180 days only if you give permission, to help Kaththokra learn; without permission they are kept 7 days for disputes, then deleted. Location and device data (EXIF) are removed on your phone before upload.",
      ),
    },
    {
      h: t("এআই সহকারী", "AI assistant"),
      p: t(
        "চ্যাটে যা লেখেন তা উত্তর তৈরির জন্য Google-এর AI (Gemini) ও Google Search-এ পাঠানো হয়। আমরা কথোপকথন জমা রাখি না; তা শুধু আপনার ফোনে থাকে, ট্যাব বন্ধ করলে মুছে যায়। চ্যাটে NID, পিন বা ফোন নম্বর লিখবেন না।",
        "What you write in the chat is sent to Google's AI (Gemini) and Google Search to make the answer. We don't store the conversation; it stays on your phone until you close the tab. Don't write your NID, PIN or phone number in the chat.",
      ),
    },
    {
      h: t("এআই ভয়েস এজেন্ট", "AI voice agent"),
      p: t(
        "কলের সময় আপনার কথা লেখায় বদলায় আপনার ব্রাউজারের সেবা (যেমন Chrome-এ Google); আমাদের সার্ভারে কোনো অডিও আসে না। লেখাটি চ্যাটের মতোই উত্তর তৈরিতে পাঠানো হয়। আমরা কল রেকর্ড করি না, জমাও রাখি না।",
        "During a call your browser's own service turns your speech into text (for example Google in Chrome); no audio reaches our servers. The text is then handled like the chat. We don't record or store calls.",
      ),
    },
    {
      h: t("পেমেন্ট", "Payments"),
      p: t(
        "টাকা কাটে বাংলালিংক, আপনার দেওয়া কোডের পরে। আমরা কখনো আপনার ব্যালেন্স দেখি না।",
        "Banglalink charges you, only after you enter your code. We never see your balance.",
      ),
    },
    {
      h: t("এলাকাভিত্তিক তথ্য", "Area data"),
      p: t(
        "রোগ কোথায় ছড়াচ্ছে বোঝার জন্য আমরা শুধু উপজেলাভিত্তিক মোট সংখ্যা দেখি। ৫টির কম ঘটনা থাকলে সেই এলাকা দেখানো হয় না।",
        "To see where disease spreads we only look at upazila totals. Areas with fewer than 5 cases are hidden.",
      ),
    },
    {
      h: t("আপনার অধিকার", "Your rights"),
      p: t("আপনার তথ্য মুছে ফেলতে চাইলে ১৬১২৩-এ কল করুন বা PD HELP লিখে SMS করুন।", "To delete your data, call 16123 or SMS PD HELP."),
    },
  ];
  return (
    <div>
      <PageHeader back="/settings" title={t("গোপনীয়তা নীতি", "Privacy policy")} subtitle={t("সর্বশেষ হালনাগাদ: ১৪ ডিসেম্বর ২০২৬", "Last updated: 14 December 2026")} />
      <div className="space-y-6">
        {sections.map((s) => (
          <section key={s.h}>
            <h2 className="mb-1.5 font-semibold">{s.h}</h2>
            <p className="leading-relaxed text-ink-2">{s.p}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
