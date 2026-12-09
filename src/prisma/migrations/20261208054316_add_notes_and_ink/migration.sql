-- CreateTable
CREATE TABLE "notes" (
    "id" UUID NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "content" JSONB NOT NULL DEFAULT '{"v":1,"blocks":[]}',
    "plain_text" TEXT NOT NULL DEFAULT '',
    "has_ink" BOOLEAN NOT NULL DEFAULT false,
    "has_image" BOOLEAN NOT NULL DEFAULT false,
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "pinned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ink_strokes" (
    "id" UUID NOT NULL,
    "note_id" UUID NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tool" TEXT NOT NULL DEFAULT 'pen',
    "color" TEXT NOT NULL,
    "width" DOUBLE PRECISION NOT NULL,
    "points" JSONB NOT NULL,
    "z_index" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ink_strokes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notes_user_id_synced_at_idx" ON "notes"("user_id", "synced_at");

-- CreateIndex
CREATE INDEX "ink_strokes_note_id_idx" ON "ink_strokes"("note_id");

-- CreateIndex
CREATE INDEX "ink_strokes_user_id_synced_at_idx" ON "ink_strokes"("user_id", "synced_at");

-- AddForeignKey
ALTER TABLE "notes" ADD CONSTRAINT "notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ink_strokes" ADD CONSTRAINT "ink_strokes_note_id_fkey" FOREIGN KEY ("note_id") REFERENCES "notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ink_strokes" ADD CONSTRAINT "ink_strokes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("user_id") ON DELETE CASCADE ON UPDATE CASCADE;
