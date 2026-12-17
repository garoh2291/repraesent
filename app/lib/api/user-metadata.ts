import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./axios-instance";
import { useAuthContext } from "~/providers/auth-provider";

/**
 * The signed-in person's own flags, stored on the server (migration 243), so
 * "seen" follows them to every phone and browser. Keys are allow-listed by the
 * API (USER_METADATA_KEYS in nestjs-monolith).
 */
export type UserMetadataKey = "announce.help_center";

export const userMetadataKeys = {
  mine: (userId: string | undefined) => ["user-metadata", userId] as const,
};

export async function getMyMetadata(): Promise<Record<string, unknown>> {
  const { data } = await apiClient.get<Record<string, unknown>>("/users/me/metadata");
  return data ?? {};
}

export async function setMyMetadata(key: UserMetadataKey, value: unknown = true): Promise<void> {
  await apiClient.put(`/users/me/metadata/${encodeURIComponent(key)}`, { value });
}

export function useMyMetadata() {
  const { user } = useAuthContext();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: userMetadataKeys.mine(user?.id),
    queryFn: getMyMetadata,
    enabled: !!user?.id,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const mutation = useMutation({
    mutationFn: ({ key, value }: { key: UserMetadataKey; value?: unknown }) => setMyMetadata(key, value),
    // Optimistic: a flag the person just answered must never come back, even if the write is slow.
    onMutate: ({ key, value }) => {
      qc.setQueryData<Record<string, unknown>>(userMetadataKeys.mine(user?.id), (old) => ({ ...(old ?? {}), [key]: value ?? true }));
    },
  });
  return {
    loaded: query.isSuccess,
    failed: query.isError,
    data: query.data ?? {},
    set: (key: UserMetadataKey, value?: unknown) => mutation.mutate({ key, value }),
  };
}
