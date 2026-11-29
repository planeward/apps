ALTER TABLE "level_settings" ADD COLUMN "announce_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_channel_id" text;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_template" text DEFAULT '🎉 {member} reached level {level}: {levelName}!' NOT NULL;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_mention" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_min_level" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_last_error" text;--> statement-breakpoint
ALTER TABLE "level_settings" ADD COLUMN "announce_last_error_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "announced_level" integer DEFAULT 0 NOT NULL;