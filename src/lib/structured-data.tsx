// ============ JSON-LD Structured Data ============
// بيساعد Google يفهم المحتوى ويعرضه في Rich Results

import { SITE_CONFIG } from "./constants";

const BASE_URL = SITE_CONFIG.url;

// كل كيان ليه @id ثابت، فجوجل والـ AI يفهموا إن الأكاديمية وأحمد أمين نفس الكيان في كل الصفحات
export const ORG_ID = `${BASE_URL}/#organization`;
export const PERSON_ID = `${BASE_URL}/#ahmed-ameen`;
const PROFILES = Object.values(SITE_CONFIG.links);

function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

const PERSON = {
  "@type": "Person",
  "@id": PERSON_ID,
  name: "أحمد أمين",
  alternateName: ["Ahmed Ameen", "Ahmad Ameen"],
  url: `${BASE_URL}/about`,
  image: `${BASE_URL}/images/03.png`,
  jobTitle: "مصمم جرافيك ومؤسس أكاديمية أمين",
  description:
    "مصمم جرافيك بخبرة أكتر من 10 سنين في السوق المصري والخليجي، ومدير تسويق سابق. مؤسس أكاديمية أمين لتعليم مهارات التصميم والعمل الحر بالعربي.",
  worksFor: { "@id": ORG_ID },
  knowsAbout: ["تصميم جرافيك", "الهوية البصرية", "الذكاء الاصطناعي في التصميم", "العمل الحر", "التسويق الرقمي"],
  sameAs: PROFILES,
};

const ORGANIZATION = {
  "@type": "EducationalOrganization",
  "@id": ORG_ID,
  name: "أكاديمية أمين",
  alternateName: "Ameen Academy",
  url: BASE_URL,
  logo: { "@type": "ImageObject", url: `${BASE_URL}/images/icon-512.png`, width: 512, height: 512 },
  description:
    "أكاديمية مصرية أونلاين بتعلّم تصميم الجرافيك بالعامية المصرية: كورس مجاني من 33 درس، بريفات تدريب للمصممين، ومنتورشيب 1 على 1 مع أحمد أمين.",
  foundingDate: "2026",
  founder: { "@id": PERSON_ID },
  knowsAbout: ["تصميم جرافيك", "الهوية البصرية", "الذكاء الاصطناعي في التصميم", "العمل الحر"],
  address: { "@type": "PostalAddress", addressCountry: "EG", addressLocality: "Cairo" },
  areaServed: ["EG", "SA", "AE", "KW", "QA", "BH", "OM", "JO", "LB", "IQ", "MA", "DZ", "TN", "LY", "SD", "PS", "SY", "YE"].map((name) => ({ "@type": "Country", name })),
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer service",
    email: "info@ameen.academy",
    availableLanguage: ["Arabic", "English"],
  },
};

/** بيتحط مرة واحدة في كل صفحات الموقع */
export function SiteSchema() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          ORGANIZATION,
          PERSON,
          {
            "@type": "WebSite",
            "@id": `${BASE_URL}/#website`,
            name: "أكاديمية أمين",
            alternateName: "Ameen Academy",
            url: BASE_URL,
            inLanguage: "ar",
            publisher: { "@id": ORG_ID },
          },
        ],
      }}
    />
  );
}

export function AboutSchema() {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "AboutPage",
        url: `${BASE_URL}/about`,
        inLanguage: "ar",
        about: { "@id": ORG_ID },
        mainEntity: { "@id": PERSON_ID },
      }}
    />
  );
}

// ============ Course Schema ============
interface CourseSchemaProps {
  title: string;
  description: string;
  slug: string;
  thumbnail?: string | null;
  price: number; // بالقرش
  duration: number; // بالثانية
  rating?: number;
  ratingCount?: number;
  category: string;
  level: string;
  publishedAt?: Date | null;
  updatedAt?: Date;
  sections: { title: string; lessons: { title: string; duration: number }[] }[];
}

const isoDuration = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `PT${minutes >= 60 ? `${Math.floor(minutes / 60)}H` : ""}${minutes % 60 ? `${minutes % 60}M` : ""}`;
};

export function CourseSchema(props: CourseSchemaProps) {
  const free = props.price === 0;
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "Course",
        "@id": `${BASE_URL}/courses/${props.slug}#course`,
        name: props.title,
        description: props.description,
        url: `${BASE_URL}/courses/${props.slug}`,
        inLanguage: "ar",
        isAccessibleForFree: free,
        educationalLevel: props.level === "BEGINNER" ? "Beginner" : props.level === "INTERMEDIATE" ? "Intermediate" : "Advanced",
        about: { "@type": "Thing", name: props.category },
        provider: { "@id": ORG_ID },
        image: props.thumbnail || undefined,
        datePublished: props.publishedAt?.toISOString(),
        dateModified: props.updatedAt?.toISOString(),
        offers: {
          "@type": "Offer",
          category: free ? "Free" : "Paid",
          price: props.price / 100,
          priceCurrency: "EGP",
          availability: "https://schema.org/InStock",
          url: `${BASE_URL}/courses/${props.slug}`,
        },
        hasCourseInstance: {
          "@type": "CourseInstance",
          courseMode: "Online",
          courseWorkload: isoDuration(props.duration),
          instructor: { "@id": PERSON_ID },
        },
        syllabusSections: props.sections.map((section) => ({
          "@type": "Syllabus",
          name: section.title,
          description: section.lessons.map((l) => l.title).join("، "),
          timeRequired: isoDuration(section.lessons.reduce((sum, l) => sum + l.duration, 0)),
        })),
        aggregateRating:
          props.rating && props.ratingCount
            ? { "@type": "AggregateRating", ratingValue: props.rating.toFixed(1), bestRating: "5", worstRating: "1", ratingCount: props.ratingCount }
            : undefined,
      }}
    />
  );
}

// ============ FAQ Schema ============
interface FaqItem {
  q: string;
  a: string;
}

export function FaqSchema({ faqs }: { faqs: FaqItem[] }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.a,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

// ============ BreadcrumbList Schema ============
interface BreadcrumbItem {
  name: string;
  url: string;
}

export function BreadcrumbSchema({ items }: { items: BreadcrumbItem[] }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
