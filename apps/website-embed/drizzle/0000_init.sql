CREATE TABLE "access_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"code" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	"member_id" text,
	"member_name" text,
	"holder_kind" text,
	"claimed_at" timestamp with time zone,
	"assigned_by" text,
	"revoked_at" timestamp with time zone,
	"revoked_by" text,
	"revoked_reason" text,
	"imported_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "access_codes_status_check" CHECK (status in ('available', 'claimed', 'revoked')),
	CONSTRAINT "access_codes_holder_kind_check" CHECK (holder_kind is null or holder_kind in ('member', 'staff')),
	CONSTRAINT "access_codes_claimed_has_holder_check" CHECK (status <> 'claimed' or member_id is not null)
);
--> statement-breakpoint
CREATE TABLE "app_channels" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"name" text,
	"category_id" text,
	"source" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_channels_installation_id_channel_id_pk" PRIMARY KEY("installation_id","channel_id"),
	CONSTRAINT "app_channels_source_check" CHECK (source in ('webhook', 'viewer'))
);
--> statement-breakpoint
CREATE TABLE "embed_configs" (
	"installation_id" text NOT NULL,
	"channel_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"url" text NOT NULL,
	"mode" text NOT NULL,
	"codes_enabled" boolean DEFAULT false NOT NULL,
	"low_pool_threshold" integer DEFAULT 10 NOT NULL,
	"framability" jsonb,
	"updated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "embed_configs_installation_id_channel_id_pk" PRIMARY KEY("installation_id","channel_id"),
	CONSTRAINT "embed_configs_mode_check" CHECK (mode in ('embed', 'launch')),
	CONSTRAINT "embed_configs_title_check" CHECK (char_length(title) <= 80),
	CONSTRAINT "embed_configs_description_check" CHECK (char_length(description) <= 240)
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
CREATE TABLE "member_status" (
	"installation_id" text NOT NULL,
	"member_id" text NOT NULL,
	"status" text NOT NULL,
	"event_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_status_installation_id_member_id_pk" PRIMARY KEY("installation_id","member_id"),
	CONSTRAINT "member_status_status_check" CHECK (status in ('ACTIVE', 'SUSPENDED', 'REVOKED'))
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
	"delivery_id" text PRIMARY KEY NOT NULL,
	"event" text NOT NULL,
	"installation_id" text NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "access_codes_channel_code_key" ON "access_codes" USING btree ("installation_id","channel_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "access_codes_one_claimed_per_member_key" ON "access_codes" USING btree ("installation_id","channel_id","member_id") WHERE status = 'claimed';--> statement-breakpoint
CREATE INDEX "access_codes_channel_status_created_idx" ON "access_codes" USING btree ("installation_id","channel_id","status","created_at");