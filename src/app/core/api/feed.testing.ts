import { HttpTestingController } from '@angular/common/http/testing';

interface TestPackage {
  readonly id: string;
  readonly versions: readonly { readonly version: string }[];
}

export interface TestFeed {
  readonly rootFingerprint?: string | null;
  readonly data: readonly TestPackage[];
}

/** Answers what the static client has asked for: the feed of the lists, or the file of one package. */
export function answerFeed(http: HttpTestingController, feed: TestFeed): void {
  for (const call of http.match(() => true)) {
    const id = /\/query\/packages\/(.+)\.json$/.exec(call.request.url)?.[1];
    const item = feed.data.find((candidate) => candidate.id === id);
    if (!id) call.flush(feed);
    else if (item) call.flush(item);
    else call.flush('', { status: 404, statusText: 'Not Found' });
  }
}
