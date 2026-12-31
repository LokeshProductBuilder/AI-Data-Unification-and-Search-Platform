/** The owner's logins, including test ones. They would skew the activity page. */
export function ownLogins(): string[] {
  return [process.env.OWNER_CLERK_ID, ...(process.env.OWNER_TEST_CLERK_IDS ?? "").split(",")]
    .map((id) => id?.trim())
    .filter((id): id is string => Boolean(id));
}

/** Only this Clerk user can open the activity page. Empty means nobody can. */
export function isOwner(clerkId: string | null | undefined): boolean {
  const owner = process.env.OWNER_CLERK_ID;
  return Boolean(owner && clerkId && clerkId === owner);
}
