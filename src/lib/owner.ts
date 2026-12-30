/** Only this Clerk user can open the activity page. Empty means nobody can. */
export function isOwner(clerkId: string | null | undefined): boolean {
  const owner = process.env.OWNER_CLERK_ID;
  return Boolean(owner && clerkId && clerkId === owner);
}
