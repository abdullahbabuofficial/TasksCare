/**
 * Task templates — pre-defined campaign blueprints for advertiser clients.
 *
 * Each template carries a set of placeholder variables (e.g. `{keyword}`,
 * `{target_url}`, `{min_minutes}`) that the agent fills in once. The template
 * then expands the title, description, and requirements list with those
 * values, and returns a fully populated draft for the CreateTask form.
 *
 * Why templates?
 * - Agents shouldn't have to write 8 detailed requirement steps from scratch.
 * - Workers benefit from consistent, structured proof requests across
 *   campaigns of the same kind.
 * - Reviewers benefit from predictable proof formats per template.
 */

import type { TaskType } from "@/app/components/TaskCard";
import type { LucideIcon } from "lucide-react";
import {
  Search,
  PlayCircle,
  Layers,
  Heart,
  Smartphone,
  Mail,
  Instagram,
  Facebook,
  Star,
  ClipboardList,
  MapPin,
  FileText,
} from "lucide-react";

export type TaskTemplateCategory =
  | "search"
  | "web"
  | "video"
  | "app"
  | "social"
  | "review"
  | "data";

export const CATEGORY_LABELS: Record<TaskTemplateCategory, string> = {
  search: "Search & Visit",
  web: "Web Engagement",
  video: "Video & Streaming",
  app: "App Install",
  social: "Social Media",
  review: "Reviews & Surveys",
  data: "Data Entry",
};

export type TemplateVariableType = "text" | "url" | "number" | "select" | "textarea";

export interface TemplateVariable {
  /** Placeholder key, e.g. "keyword". Used in `{keyword}` substitution. */
  key: string;
  label: string;
  /** Helper text shown under the input. */
  hint?: string;
  type: TemplateVariableType;
  placeholder?: string;
  defaultValue?: string;
  required?: boolean;
  min?: number;
  max?: number;
  options?: Array<{ value: string; label: string }>;
}

export interface TaskTemplate {
  id: string;
  category: TaskTemplateCategory;
  /** Mapped TaskType when the task is created. */
  type: TaskType;
  icon: LucideIcon;
  label: string;
  /** One-line summary shown on the picker card. */
  tagline: string;
  /** Suggested reward in USD. Agent can override. */
  suggestedReward: number;
  suggestedDifficulty: "easy" | "medium" | "hard";
  /** Default expiry in days. */
  suggestedDurationDays: number;
  /** Default total slots. */
  suggestedSlots: number;
  variables: TemplateVariable[];
  /** Title, description and requirements use `{variable}` substitution. */
  titleTemplate: string;
  descriptionTemplate: string;
  requirementsTemplate: string[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Replaces every `{key}` in `text` with the corresponding value. */
function substitute(text: string, values: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}/g, (_, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : `{${key}}`,
  );
}

export interface TemplateApplyResult {
  type: TaskType;
  title: string;
  description: string;
  requirements: string[];
  rewardUsd: number;
  difficulty: "easy" | "medium" | "hard";
  durationDays: number;
  totalSlots: number;
}

/**
 * Expands a template with the supplied variable values. Empty values are kept
 * as `{key}` so agents can still preview unfinished templates.
 */
export function applyTemplate(
  template: TaskTemplate,
  values: Record<string, string>,
): TemplateApplyResult {
  return {
    type: template.type,
    title: substitute(template.titleTemplate, values),
    description: substitute(template.descriptionTemplate, values),
    requirements: template.requirementsTemplate.map((line) => substitute(line, values)),
    rewardUsd: template.suggestedReward,
    difficulty: template.suggestedDifficulty,
    durationDays: template.suggestedDurationDays,
    totalSlots: template.suggestedSlots,
  };
}

// ---------------------------------------------------------------------------
// Library
// ---------------------------------------------------------------------------

export const TASK_TEMPLATES: TaskTemplate[] = [
  // ───────────────────────────── Search & Visit ──────────────────────────
  {
    id: "google-search-visit",
    category: "search",
    type: "google_search_visit",
    icon: Search,
    label: "Google Search → Site Visit",
    tagline: "Search a keyword on Google, click our result, browse for N minutes",
    suggestedReward: 0.4,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 100,
    variables: [
      {
        key: "keyword",
        label: "Search keyword",
        hint: "Exact phrase the worker should type into Google",
        type: "text",
        placeholder: "best running shoes 2026",
        required: true,
      },
      {
        key: "target_url",
        label: "Target site URL",
        hint: "The result the worker must click on",
        type: "url",
        placeholder: "https://example.com",
        required: true,
      },
      {
        key: "min_minutes",
        label: "Minimum time on site",
        hint: "Workers must stay engaged at least this long",
        type: "number",
        defaultValue: "5",
        min: 1,
        max: 30,
        required: true,
      },
      {
        key: "pages_list",
        label: "Pages to visit (comma-separated)",
        hint: "Specific pages the worker should browse during the session",
        type: "textarea",
        placeholder: "Home, About, Products, Contact",
        defaultValue: "Home, About, Contact",
        required: true,
      },
    ],
    titleTemplate: 'Search "{keyword}" on Google and visit {target_url}',
    descriptionTemplate:
      "We're driving organic traffic for our client {target_url}. Search the keyword on Google, click our result, browse the site for at least {min_minutes} minutes, and screenshot every page you visit.",
    requirementsTemplate: [
      "Open google.com in a fresh browser (incognito strongly recommended)",
      'Search the exact keyword: "{keyword}"',
      "Scroll past any ads to find the organic search result for {target_url}",
      "Click that result and let the page fully load",
      "Stay on the homepage for at least 60 seconds",
      "Visit each of these pages on the site: {pages_list}",
      "Spend at least {min_minutes} minutes total on the site",
      "Take a full-screen screenshot of every page you visit",
      "Combine all screenshots into one image (PDF or composite)",
      "Upload the proof and paste the search keyword + visited pages in the notes",
    ],
  },

  {
    id: "brand-search-engage",
    category: "search",
    type: "brand_engagement",
    icon: Heart,
    label: "Brand Search & Multi-Page Engage",
    tagline: "Search the brand, click result, scroll + click on multiple pages",
    suggestedReward: 0.45,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 7,
    suggestedSlots: 150,
    variables: [
      {
        key: "brand_name",
        label: "Brand name to search",
        type: "text",
        placeholder: "TasksCare",
        required: true,
      },
      {
        key: "target_pages",
        label: "Pages to engage with",
        hint: "Comma-separated list shown in the requirements",
        type: "textarea",
        placeholder: "Pricing, Use Cases, Customer Stories",
        required: true,
      },
      {
        key: "session_minutes",
        label: "Total session length (minutes)",
        type: "number",
        defaultValue: "5",
        min: 3,
        max: 30,
        required: true,
      },
    ],
    titleTemplate: 'Search "{brand_name}" on Google and explore the website',
    descriptionTemplate:
      'Search our brand on Google, click the first organic result, then explore multiple pages on the site. We use this campaign to validate that our brand keyword surfaces our website and that engaged visitors find what they\'re looking for.',
    requirementsTemplate: [
      "Open Google in a fresh browser tab (incognito mode preferred)",
      'Search the exact brand name: "{brand_name}"',
      "Click the first organic search result (skip any ads marked with 'Sponsored')",
      "On the homepage, scroll slowly to the bottom and back to the top",
      "Visit each of these pages: {target_pages}",
      "On at least one page, click any contact / CTA button (do not submit a real inquiry)",
      "Total session must last at least {session_minutes} minutes",
      "Take a screenshot of every page you visited (full window)",
      "Submit all screenshots stitched into a single image or PDF",
    ],
  },

  // ─────────────────────────────── Web ────────────────────────────────────
  {
    id: "multi-page-tour",
    category: "web",
    type: "multi_page_tour",
    icon: Layers,
    label: "Multi-Page Screenshot Tour",
    tagline: "Visit specific pages and screenshot each one",
    suggestedReward: 0.3,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 100,
    variables: [
      {
        key: "target_url",
        label: "Website URL",
        type: "url",
        placeholder: "https://example.com",
        required: true,
      },
      {
        key: "pages",
        label: "Pages to visit",
        hint: "Listed in the requirements, comma-separated",
        type: "textarea",
        placeholder: "Home, About, Services, Pricing, Contact",
        required: true,
      },
      {
        key: "min_seconds_per_page",
        label: "Minimum seconds per page",
        type: "number",
        defaultValue: "30",
        min: 10,
        max: 300,
        required: true,
      },
    ],
    titleTemplate: "Visit {target_url} and screenshot {pages}",
    descriptionTemplate:
      "Visit our client's website and capture a screenshot of every page listed below. Each screenshot must show the full page header and at least the first scroll of content.",
    requirementsTemplate: [
      "Open {target_url} in a desktop browser (incognito recommended)",
      "Visit each of these pages in order: {pages}",
      "On every page, wait at least {min_seconds_per_page} seconds for content to render",
      "Take a full-page screenshot (use browser screenshot tool, Lightshot, or GoFullPage)",
      "Make sure the URL bar is visible in each screenshot",
      "Save all screenshots into a single zip or PDF",
      "Upload the file as proof and list the visited pages in the notes",
    ],
  },

  {
    id: "newsletter-signup",
    category: "web",
    type: "website_signup",
    icon: Mail,
    label: "Newsletter Signup + Email Confirm",
    tagline: "Subscribe to our client's newsletter and confirm via email",
    suggestedReward: 0.35,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 100,
    variables: [
      {
        key: "target_url",
        label: "Signup page URL",
        type: "url",
        placeholder: "https://example.com",
        required: true,
      },
      {
        key: "newsletter_section",
        label: "Where the form is on the page",
        hint: "Helps the worker find it quickly",
        type: "text",
        placeholder: "Footer, popup after 5 seconds",
        defaultValue: "Footer signup form",
        required: true,
      },
    ],
    titleTemplate: "Subscribe to {target_url} newsletter",
    descriptionTemplate:
      "Sign up for our client's email newsletter and confirm via email. We use this campaign to validate the entire opt-in flow.",
    requirementsTemplate: [
      "Visit {target_url}",
      "Find the newsletter signup form ({newsletter_section})",
      "Enter your real email address (you'll need to confirm it)",
      "Submit the form",
      "Check your email inbox (including the spam folder)",
      "Click the confirmation link in the email",
      "Take a screenshot of: (1) the signup form before submitting, (2) the confirmation page, (3) the welcome email",
      "Upload all 3 screenshots together",
    ],
  },

  // ─────────────────────────────── Video ─────────────────────────────────
  {
    id: "youtube-watch-engage",
    category: "video",
    type: "video_watch_engage",
    icon: PlayCircle,
    label: "YouTube Watch + Like + Subscribe",
    tagline: "Watch a video for N minutes, like, subscribe, and comment",
    suggestedReward: 0.5,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 14,
    suggestedSlots: 200,
    variables: [
      {
        key: "video_url",
        label: "YouTube video URL",
        type: "url",
        placeholder: "https://youtube.com/watch?v=…",
        required: true,
      },
      {
        key: "min_minutes_watched",
        label: "Minimum minutes watched",
        type: "number",
        defaultValue: "5",
        min: 1,
        max: 60,
        required: true,
      },
      {
        key: "comment_keyword",
        label: "Keyword the comment must contain",
        hint: "Helps you verify authentic engagement, not bot spam",
        type: "text",
        placeholder: "tutorial",
        required: true,
      },
    ],
    titleTemplate: "Watch & engage on our YouTube video",
    descriptionTemplate:
      "Watch our client's YouTube video for at least {min_minutes_watched} minutes, leave a meaningful comment, like the video, and subscribe to the channel.",
    requirementsTemplate: [
      "Open the video URL: {video_url}",
      "Sign in with your YouTube/Google account",
      "Play the video and watch for at least {min_minutes_watched} minutes (don't mute)",
      "Click the Like button under the video",
      "Subscribe to the channel",
      'Leave a thoughtful comment that includes the word "{comment_keyword}"',
      "Take a screenshot showing all four signals: video time elapsed, like button highlighted, your subscribed status, and your comment visible",
      "Upload the screenshot",
    ],
  },

  // ─────────────────────────────── App ───────────────────────────────────
  {
    id: "app-install-use",
    category: "app",
    type: "app_install",
    icon: Smartphone,
    label: "App Install + Active Use",
    tagline: "Install our app, use it for N minutes, perform a specific action",
    suggestedReward: 0.6,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 14,
    suggestedSlots: 200,
    variables: [
      {
        key: "app_name",
        label: "App name",
        type: "text",
        placeholder: "TasksCare",
        required: true,
      },
      {
        key: "store_url",
        label: "Play Store / App Store URL",
        type: "url",
        placeholder: "https://play.google.com/store/apps/details?id=…",
        required: true,
      },
      {
        key: "min_minutes_used",
        label: "Minimum minutes of active use",
        type: "number",
        defaultValue: "5",
        min: 1,
        max: 60,
        required: true,
      },
      {
        key: "action_to_perform",
        label: "Specific action the user must perform",
        hint: "e.g. 'Complete onboarding and check the rewards screen'",
        type: "textarea",
        placeholder: "Sign up, browse 3 categories, add one item to favourites",
        required: true,
      },
    ],
    titleTemplate: "Install {app_name} and use it for {min_minutes_used} minutes",
    descriptionTemplate:
      "Install our partner app, use it actively for the duration, perform the specified action, and submit screenshots showing each step.",
    requirementsTemplate: [
      "Open the Play Store / App Store on your device",
      "Search for {app_name} or open: {store_url}",
      "Install the app (must be a fresh install — uninstall first if you already have it)",
      "Open the app and complete the welcome / signup flow if any",
      "Use the app actively for at least {min_minutes_used} minutes",
      "Perform this specific action: {action_to_perform}",
      "Take screenshots of: (1) install confirmation, (2) the app's home screen, (3) the action you performed",
      "Don't uninstall the app for at least 7 days",
      "Upload all 3 screenshots",
    ],
  },

  // ─────────────────────────────── Social ────────────────────────────────
  {
    id: "instagram-multi-action",
    category: "social",
    type: "social_follow",
    icon: Instagram,
    label: "Instagram Follow + Like + Comment",
    tagline: "Follow our account, engage with a recent post, view a story",
    suggestedReward: 0.3,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 200,
    variables: [
      {
        key: "instagram_handle",
        label: "Instagram handle",
        hint: "Without the @ — workers will search for this",
        type: "text",
        placeholder: "taskscare",
        required: true,
      },
      {
        key: "post_url",
        label: "Specific post URL",
        type: "url",
        placeholder: "https://instagram.com/p/…",
        required: true,
      },
    ],
    titleTemplate: "Follow @{instagram_handle} and engage on Instagram",
    descriptionTemplate:
      "Follow our client's Instagram account, like a recent post, leave a comment, and view at least one story.",
    requirementsTemplate: [
      "Open Instagram and sign in",
      'Search for "{instagram_handle}"',
      "Tap Follow on the account",
      "Open the specified post: {post_url}",
      "Tap the heart (like) on the post",
      "Leave a meaningful comment (at least 3 words, not emoji-only)",
      "View at least one story from the account (if any are available)",
      "Take a screenshot showing: profile page (Following badge visible), the liked post, your comment",
      "Upload the screenshot",
    ],
  },

  {
    id: "facebook-page-engage",
    category: "social",
    type: "facebook_like",
    icon: Facebook,
    label: "Facebook Page Like + Post Engage",
    tagline: "Like our page, react to the featured post, share to timeline",
    suggestedReward: 0.35,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 200,
    variables: [
      {
        key: "page_url",
        label: "Facebook page URL",
        type: "url",
        placeholder: "https://facebook.com/taskscare",
        required: true,
      },
      {
        key: "post_url",
        label: "Specific post URL to engage with",
        type: "url",
        placeholder: "https://facebook.com/taskscare/posts/…",
        required: true,
      },
    ],
    titleTemplate: "Like our Facebook page and engage with the featured post",
    descriptionTemplate:
      "Like our client's Facebook page and engage with their featured post (like + comment + share).",
    requirementsTemplate: [
      "Open Facebook in your browser or the app",
      "Visit the page: {page_url}",
      "Click Like on the page",
      "Open the featured post: {post_url}",
      "Click Like on the post",
      "Leave a relevant comment (no spam phrases like 'great' or 'nice')",
      "Share the post to your timeline (set audience to public or friends)",
      "Take screenshots of: (1) liked page, (2) your reaction on the post, (3) your comment, (4) your share",
      "Upload all 4 screenshots",
    ],
  },

  // ───────────────────────── Reviews & Surveys ───────────────────────────
  {
    id: "google-business-review",
    category: "review",
    type: "review",
    icon: MapPin,
    label: "Google Business Review",
    tagline: "Leave an authentic Google review for a local business",
    suggestedReward: 0.5,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 14,
    suggestedSlots: 100,
    variables: [
      {
        key: "business_name",
        label: "Business name",
        type: "text",
        placeholder: "TasksCare HQ",
        required: true,
      },
      {
        key: "google_maps_url",
        label: "Google Maps listing URL",
        type: "url",
        placeholder: "https://maps.google.com/…",
        required: true,
      },
      {
        key: "star_rating",
        label: "Star rating to leave",
        type: "select",
        options: [
          { value: "5 stars", label: "5 stars" },
          { value: "4 stars", label: "4 stars" },
        ],
        defaultValue: "5 stars",
        required: true,
      },
    ],
    titleTemplate: "Leave a Google review for {business_name}",
    descriptionTemplate:
      "Help our client improve their local Google presence with an authentic review. Honest, specific reviews are favoured by Google's ranking algorithm.",
    requirementsTemplate: [
      'Open Google Maps and search for "{business_name}", or use: {google_maps_url}',
      "Click on the business listing",
      'Scroll down and tap "Write a review"',
      "Give a {star_rating} rating",
      "Write a genuine review (minimum 30 words) focused on the business's quality, service, and what stood out",
      "Optionally add a photo (boosts review visibility)",
      "Submit the review",
      "Take a screenshot of your review live on the listing",
      "Upload the screenshot",
    ],
  },

  {
    id: "product-review",
    category: "review",
    type: "review",
    icon: Star,
    label: "Product Review with Screenshots",
    tagline: "Write a detailed product review and submit it on the listing",
    suggestedReward: 0.5,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 14,
    suggestedSlots: 100,
    variables: [
      {
        key: "product_url",
        label: "Product page URL",
        type: "url",
        placeholder: "https://example.com/product/abc",
        required: true,
      },
      {
        key: "min_words",
        label: "Minimum word count",
        type: "number",
        defaultValue: "50",
        min: 30,
        max: 500,
        required: true,
      },
    ],
    titleTemplate: "Write a {min_words}+ word review on the product page",
    descriptionTemplate:
      "Visit our client's product page, write a detailed review covering features, fit and recommendation, then submit it on the listed platform.",
    requirementsTemplate: [
      "Visit the product page: {product_url}",
      "Read the product description carefully",
      "Write a review of at least {min_words} words covering: features you liked, who it's for, why you'd recommend it",
      "Submit the review on the page",
      "Wait for the review to appear (may take a few minutes)",
      "Take a screenshot showing your review live on the product page",
      "Take a second screenshot of your review draft (your raw text)",
      "Upload both screenshots",
    ],
  },

  {
    id: "branded-survey",
    category: "review",
    type: "survey",
    icon: ClipboardList,
    label: "Branded Customer Survey",
    tagline: "Complete a branded survey honestly, screenshot the thank-you page",
    suggestedReward: 0.4,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 200,
    variables: [
      {
        key: "survey_url",
        label: "Survey link",
        type: "url",
        placeholder: "https://example.com/survey",
        required: true,
      },
      {
        key: "min_minutes",
        label: "Minimum time on survey",
        hint: "Random/rushed responses are filtered out automatically",
        type: "number",
        defaultValue: "5",
        min: 2,
        max: 30,
        required: true,
      },
    ],
    titleTemplate: "Complete the customer survey ({min_minutes}+ minutes)",
    descriptionTemplate:
      "Fill out our client's customer-experience survey honestly. Real opinions are exactly what they need — the platform detects and rejects rushed or random responses.",
    requirementsTemplate: [
      "Open the survey link: {survey_url}",
      "Read each question carefully — do not rush",
      "Answer every question honestly (the platform detects rushed/random answers)",
      "Total time on the survey should be at least {min_minutes} minutes",
      'Take a screenshot of the end-of-survey "thank you" page',
      "Upload the thank-you screenshot",
    ],
  },

  // ─────────────────────────────── Data ──────────────────────────────────
  {
    id: "form-submission",
    category: "data",
    type: "data_entry",
    icon: FileText,
    label: "Form / Lead Submission",
    tagline: "Fill out a structured form with specific values",
    suggestedReward: 0.35,
    suggestedDifficulty: "easy",
    suggestedDurationDays: 7,
    suggestedSlots: 200,
    variables: [
      {
        key: "form_url",
        label: "Form URL",
        type: "url",
        placeholder: "https://example.com/contact",
        required: true,
      },
      {
        key: "fields_to_fill",
        label: "Fields and values to use",
        hint: "Multi-line. The worker will copy these into the form.",
        type: "textarea",
        placeholder: "Name: <your name>\nEmail: <your email>\nMessage: I'd like to learn more",
        required: true,
      },
    ],
    titleTemplate: "Fill out our data form",
    descriptionTemplate:
      "Complete our client's data-collection form with the specified information. Realistic, accurate input is required.",
    requirementsTemplate: [
      "Open the form URL: {form_url}",
      "Fill in all required fields with these specific values:",
      "{fields_to_fill}",
      "Use realistic, accurate information for any 'your own' fields",
      "Submit the form",
      "Wait for the success / confirmation page",
      "Take a screenshot of: (1) the filled form before submission, (2) the success page after",
      "Upload both screenshots",
    ],
  },
];

/** Returns templates filtered by category — handy for tabbed UIs. */
export function getTemplatesByCategory(
  category: TaskTemplateCategory,
): TaskTemplate[] {
  return TASK_TEMPLATES.filter((t) => t.category === category);
}
