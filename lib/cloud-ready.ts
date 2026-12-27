/** Live share and Share appear by themselves once the Supabase keys are added. */
export const cloudReady = !!process.env.NEXT_PUBLIC_SUPABASE_URL
  && !!(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
