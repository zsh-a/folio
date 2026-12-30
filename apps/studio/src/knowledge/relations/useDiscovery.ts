import { useEffect, useState } from "react";
import type { KnowledgeNote } from "@folio/knowledge-core/model";
import { discover, type Relations } from "./index";
import { delta, materialize, type DiscoveryResult } from "./discoveryMirror";

interface Request {
  index: Relations;
  note: KnowledgeNote;
  receive: (result: ReturnType<typeof discover>) => void;
}

/** One outstanding message and one replaceable request. A pending worker owns
 * the last sent snapshot, not necessarily the latest requested one. */
export class DiscoveryClient {
  private worker?: Worker | undefined;
  private sent?: Relations | undefined;
  private current?: Request | undefined;
  private running = false;
  private fallback = false;
  private timer?: ReturnType<typeof setTimeout> | undefined;

  request(job: Request) {
    this.current = job;
    if (!this.running) this.send(job);
    return () => {
      if (this.current === job) this.current = undefined;
    };
  }

  private send(job: Request) {
    if (this.fallback || typeof Worker === "undefined") {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        if (this.current === job) job.receive(discover(job.index, job.note));
      }, 0);
      return;
    }
    const fail = () => {
      const latest = this.current;
      this.close();
      this.fallback = true;
      if (latest) this.request(latest);
    };
    try {
      const worker = (this.worker ??= new Worker(
        new URL("./relations.worker.ts", import.meta.url),
        { type: "module" },
      ));
      worker.onmessage = ({ data }: MessageEvent<DiscoveryResult>) => {
        this.running = false;
        if (this.current === job) job.receive(materialize(job.index, data));
        else if (this.current) this.send(this.current);
      };
      worker.onerror = worker.onmessageerror = (event: Event) => {
        event.preventDefault();
        fail();
      };
      this.running = true;
      worker.postMessage(delta(this.sent, job.index, job.note.id));
      this.sent = job.index;
    } catch {
      fail();
    }
  }

  close() {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = undefined;
    this.sent = undefined;
    this.running = false;
    this.current = undefined;
  }
}

export function useDiscovery(index: Relations, note: KnowledgeNote) {
  const [client] = useState(() => new DiscoveryClient());
  const [last, setLast] = useState<{
    index: Relations;
    note: KnowledgeNote;
    result: ReturnType<typeof discover>;
  }>();
  useEffect(() => () => client.close(), [client]);
  useEffect(
    () => client.request({ index, note, receive: (result) => setLast({ index, note, result }) }),
    [client, index, note],
  );
  return last?.index === index && last.note === note ? last.result : undefined;
}
