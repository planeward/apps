CREATE TABLE "app_channels" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"name" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_channels_installation_id_channel_id_pk" PRIMARY KEY("installation_id","channel_id")
);
--> statement-breakpoint
CREATE TABLE "installations" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"workspace_name" text NOT NULL,
	"granted_permissions" text[] DEFAULT '{}' NOT NULL,
	"installed_at" timestamp with time zone NOT NULL,
	"uninstalled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "series" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"playlist_id" text,
	"sequential" boolean DEFAULT false NOT NULL,
	"completion_badge" boolean DEFAULT true NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "series_installation_id_channel_id_pk" PRIMARY KEY("installation_id","channel_id")
);
--> statement-breakpoint
CREATE TABLE "series_completions" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"viewer_kind" text NOT NULL,
	"viewer_id" text NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"badge_awarded_at" timestamp with time zone,
	CONSTRAINT "series_completions_pk" PRIMARY KEY("installation_id","channel_id","viewer_kind","viewer_id")
);
--> statement-breakpoint
CREATE TABLE "series_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"title" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "series_viewers" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"viewer_kind" text NOT NULL,
	"viewer_id" text NOT NULL,
	"name" text NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "series_viewers_pk" PRIMARY KEY("installation_id","channel_id","viewer_kind","viewer_id")
);
--> statement-breakpoint
CREATE TABLE "video_progress" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"viewer_kind" text NOT NULL,
	"viewer_id" text NOT NULL,
	"video_id" uuid NOT NULL,
	"position_seconds" integer DEFAULT 0 NOT NULL,
	"max_watched_seconds" integer DEFAULT 0 NOT NULL,
	"duration_seconds" integer DEFAULT 0 NOT NULL,
	"watched_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "video_progress_pk" PRIMARY KEY("installation_id","channel_id","viewer_kind","viewer_id","video_id")
);
--> statement-breakpoint
CREATE TABLE "videos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"section_id" uuid,
	"youtube_id" text NOT NULL,
	"title" text NOT NULL,
	"thumbnail_url" text NOT NULL,
	"duration_seconds" integer,
	"notes" text DEFAULT '' NOT NULL,
	"sort_order" integer NOT NULL,
	"removed_from_playlist_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "videos_series_youtube_id_unique" UNIQUE("installation_id","channel_id","youtube_id")
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
	"delivery_id" text PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"installation_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "series_completions" ADD CONSTRAINT "series_completions_series_fk" FOREIGN KEY ("installation_id","channel_id") REFERENCES "public"."series"("installation_id","channel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_sections" ADD CONSTRAINT "series_sections_series_fk" FOREIGN KEY ("installation_id","channel_id") REFERENCES "public"."series"("installation_id","channel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "series_viewers" ADD CONSTRAINT "series_viewers_series_fk" FOREIGN KEY ("installation_id","channel_id") REFERENCES "public"."series"("installation_id","channel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_progress" ADD CONSTRAINT "video_progress_video_id_videos_id_fk" FOREIGN KEY ("video_id") REFERENCES "public"."videos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "video_progress" ADD CONSTRAINT "video_progress_series_fk" FOREIGN KEY ("installation_id","channel_id") REFERENCES "public"."series"("installation_id","channel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_section_id_series_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."series_sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "videos" ADD CONSTRAINT "videos_series_fk" FOREIGN KEY ("installation_id","channel_id") REFERENCES "public"."series"("installation_id","channel_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "series_sections_series_idx" ON "series_sections" USING btree ("installation_id","channel_id");--> statement-breakpoint
CREATE INDEX "video_progress_video_idx" ON "video_progress" USING btree ("video_id");