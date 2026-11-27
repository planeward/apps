CREATE TABLE "installations" (
	"id" text PRIMARY KEY NOT NULL,
	"workspace_id" text NOT NULL,
	"workspace_name" text NOT NULL,
	"granted_permissions" text[] DEFAULT '{}' NOT NULL,
	"installed_at" timestamp with time zone NOT NULL,
	"uninstalled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "level_badges" (
	"installation_id" text NOT NULL,
	"level" integer NOT NULL,
	"badge_id" text NOT NULL,
	"fingerprint" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "level_badges_installation_id_level_pk" PRIMARY KEY("installation_id","level")
);
--> statement-breakpoint
CREATE TABLE "level_settings" (
	"installation_id" text PRIMARY KEY NOT NULL,
	"ladder" jsonb NOT NULL,
	"rules" jsonb NOT NULL,
	"ladder_version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "members" (
	"installation_id" text NOT NULL,
	"member_id" text NOT NULL,
	"display_name" text,
	"xp" integer DEFAULT 0 NOT NULL,
	"badge_level" integer,
	"notified_level" integer DEFAULT 1 NOT NULL,
	"hidden_at" timestamp with time zone,
	"synced_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_installation_id_member_id_pk" PRIMARY KEY("installation_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"installation_id" text NOT NULL,
	"message_id" text NOT NULL,
	"member_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "messages_installation_id_message_id_pk" PRIMARY KEY("installation_id","message_id")
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
	"delivery_id" text PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"installation_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "xp_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"installation_id" text NOT NULL,
	"member_id" text NOT NULL,
	"key" text NOT NULL,
	"source" text NOT NULL,
	"amount" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"reversed_at" timestamp with time zone,
	"reason" text,
	"actor_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "xp_entries_installation_key_unique" UNIQUE("installation_id","key"),
	CONSTRAINT "xp_entries_source_check" CHECK ("xp_entries"."source" in ('message', 'reaction', 'module', 'course', 'event', 'manual'))
);
--> statement-breakpoint
CREATE INDEX "members_installation_xp_idx" ON "members" USING btree ("installation_id","xp");--> statement-breakpoint
CREATE INDEX "xp_entries_member_occurred_idx" ON "xp_entries" USING btree ("installation_id","member_id","occurred_at");--> statement-breakpoint
CREATE INDEX "xp_entries_installation_occurred_idx" ON "xp_entries" USING btree ("installation_id","occurred_at");