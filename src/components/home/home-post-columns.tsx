"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Pause, Play, ImageIcon } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  selectHomePosts,
  splitHomePosts,
  type HomePost,
} from "@/lib/home-posts";

function PostCard({
  post,
  locale,
  duplicate,
}: {
  post: HomePost;
  locale: string;
  duplicate: boolean;
}) {
  const t = useTranslations("Home");
  const [failedImage, setFailedImage] = useState(false);
  return (
    <li>
      <Link
        href={`/${locale}/post/${post.category}/${post.slug}`}
        prefetch={false}
        tabIndex={duplicate ? -1 : undefined}
        className="group block overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <div className="relative aspect-[3/2] overflow-hidden bg-muted">
          {post.thumbnail && !failedImage ? (
            <Image
              src={post.thumbnail}
              alt=""
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw"
              className="object-cover"
              onError={() => setFailedImage(true)}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <ImageIcon aria-hidden="true" className="size-8" />
              <span className="text-sm">{t("noImage")}</span>
            </div>
          )}
        </div>
        <div className="space-y-3 p-4">
          <Badge variant="secondary">{t(`categories.${post.category}`)}</Badge>
          <h2 className="line-clamp-2 min-h-14 text-lg font-semibold leading-7">
            {post.title}
          </h2>
        </div>
      </Link>
    </li>
  );
}

function PostColumn({
  posts,
  locale,
  index,
  paused,
  moving,
}: {
  posts: HomePost[];
  locale: string;
  index: number;
  paused: boolean;
  moving: boolean;
}) {
  const t = useTranslations("Home");
  const viewport = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const segment = useRef<HTMLDivElement>(null);
  const original = useRef<HTMLUListElement>(null);
  const animation = useRef<Animation | null>(null);
  const [copies, setCopies] = useState(1);
  const [hovered, setHovered] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const animated = moving && !keyboard;
  const stopped = paused || hovered;
  const stoppedRef = useRef(stopped);

  useLayoutEffect(() => {
    stoppedRef.current = stopped;
    if (stopped) animation.current?.pause();
    else animation.current?.play();
  }, [stopped]);

  useLayoutEffect(() => {
    if (!animated) {
      animation.current?.cancel();
      animation.current = null;
      if (keyboard) {
        viewport.current
          ?.querySelector(":focus")
          ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      return;
    }
    const container = viewport.current!;
    container.scrollTop = 0;
    const measure = () => {
      const originalHeight =
        original.current?.getBoundingClientRect().height ?? 0;
      if (!originalHeight) return;
      const needed = Math.max(
        1,
        Math.ceil(container.clientHeight / originalHeight),
      );
      if (needed !== copies) {
        setCopies(needed);
        return;
      }
      const height = segment.current!.getBoundingClientRect().height;
      const old = animation.current;
      const oldDuration = Number(old?.effect?.getTiming().duration) || 1;
      const progress =
        ((Number(old?.currentTime) || 0) % oldDuration) / oldDuration;
      old?.cancel();
      const frames = [
        { transform: "translateY(0)" },
        { transform: `translateY(-${height}px)` },
      ];
      const next = track.current!.animate(
        index % 2 ? frames : frames.reverse(),
        {
          duration: (height / 20) * 1000,
          iterations: Infinity,
          easing: "linear",
        },
      );
      next.currentTime = progress * ((height / 20) * 1000);
      if (stoppedRef.current) next.pause();
      animation.current = next;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(original.current!);
    return () => {
      observer.disconnect();
      animation.current?.cancel();
      animation.current = null;
    };
  }, [animated, copies, index, keyboard, posts]);

  const renderGroup = (duplicate: boolean, key: string) => (
    <ul
      key={key}
      ref={duplicate ? undefined : original}
      aria-hidden={duplicate || undefined}
      className="flex flex-col gap-4 pb-4"
    >
      {posts.map((post) => (
        <PostCard
          key={`${post.category}/${post.slug}`}
          post={post}
          locale={locale}
          duplicate={duplicate}
        />
      ))}
    </ul>
  );

  return (
    <div
      ref={viewport}
      role="group"
      aria-label={t("column", { number: index + 1 })}
      className={cn(
        "h-full min-w-0 rounded-xl",
        animated ? "overflow-hidden" : "overflow-y-auto",
      )}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        if (event.target.matches(":focus-visible")) setKeyboard(true);
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setKeyboard(false);
      }}
    >
      <div ref={track} className={cn(animated && "will-change-transform")}>
        <div ref={segment}>
          {renderGroup(false, "original")}
          {animated &&
            Array.from({ length: copies - 1 }, (_, copy) =>
              renderGroup(true, `repeat-${copy}`),
            )}
        </div>
        {animated && (
          <div aria-hidden="true">
            {Array.from({ length: copies }, (_, copy) =>
              renderGroup(true, `loop-${copy}`),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function HomePostColumns({
  posts,
  locale,
  failed,
}: {
  posts: HomePost[];
  locale: string;
  failed: boolean;
}) {
  const t = useTranslations("Home");
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  const [selected, setSelected] = useState<HomePost[] | null>(null);
  const [count, setCount] = useState(1);
  const [reduced, setReduced] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => setSelected(selectHomePosts(posts)), [posts]);

  useEffect(() => {
    const medium = window.matchMedia("(min-width: 768px)");
    const large = window.matchMedia("(min-width: 1024px)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      setCount(large.matches ? 3 : medium.matches ? 2 : 1);
      setReduced(motion.matches);
    };
    const visibility = () => setHidden(document.hidden);
    update();
    visibility();
    for (const media of [medium, large, motion])
      media.addEventListener("change", update);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      for (const media of [medium, large, motion])
        media.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  const columns = useMemo(
    () => splitHomePosts(selected ?? [], count),
    [selected, count],
  );
  const moving = !reduced && (selected?.length ?? 0) >= 3;

  return (
    <main className="flex w-full min-w-0 flex-1 flex-col px-4 pb-4 md:px-6">
      <h1 className="sr-only">{t("title")}</h1>
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href={`/${locale}/list`}>{t("allPosts")}</Link>
        </Button>
        {moving && !failed && (
          <Button
            variant="outline"
            size="sm"
            aria-pressed={paused}
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? (
              <Play aria-hidden="true" />
            ) : (
              <Pause aria-hidden="true" />
            )}
            {paused ? t("resume") : t("pause")}
          </Button>
        )}
      </div>
      {failed || selected?.length === 0 ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-center"
        >
          <p className="text-muted-foreground">
            {failed ? t("error") : t("empty")}
          </p>
          {failed && (
            <Button
              variant="outline"
              disabled={retrying}
              onClick={() => startRetry(() => router.refresh())}
            >
              {t("retry")}
            </Button>
          )}
        </div>
      ) : (
        <div
          className={cn(
            "grid h-[calc(100svh-7rem)] min-h-80 gap-4",
            !selected
              ? "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
              : columns.length === 3
                ? "grid-cols-3"
                : columns.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-1",
          )}
          aria-busy={!selected}
          aria-label={t("title")}
        >
          {!selected
            ? [0, 1, 2].map((index) => (
                <div
                  key={index}
                  className={cn(
                    "space-y-4 overflow-hidden",
                    index === 1 && "hidden md:block",
                    index === 2 && "hidden lg:block",
                  )}
                >
                  {[0, 1, 2].map((card) => (
                    <Skeleton
                      key={card}
                      className="aspect-[3/2] w-full rounded-xl"
                    />
                  ))}
                </div>
              ))
            : columns.map((column, index) => (
                <PostColumn
                  key={`${count}-${index}`}
                  posts={column}
                  locale={locale}
                  index={index}
                  moving={moving}
                  paused={paused || hidden}
                />
              ))}
        </div>
      )}
    </main>
  );
}
