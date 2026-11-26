CREATE TABLE "staff_avatars" (
	"installation_id" text NOT NULL,
	"staff_id" text NOT NULL,
	"avatar_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_avatars_installation_id_staff_id_pk" PRIMARY KEY("installation_id","staff_id")
);
