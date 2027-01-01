-- The textbook page a learner noted for a question (문제별 메모), so the questions can be listed by page.
-- Free text ("30", "12-15", "p.30, 45", a chapter name), trimmed, at most 50 characters. One note per question; a question without a note has no row at all.
--
-- Additive: a new table that old code never reads, but the new code reads it with every learner
-- state load, so apply this BEFORE deploying that code.
CREATE TABLE question_pages (
    learner_id   uuid         NOT NULL,
    question_id  text         NOT NULL,
    page         text         NOT NULL CHECK (char_length(page) BETWEEN 1 AND 50 AND page = btrim(page)),
    updated_at   timestamptz  NOT NULL DEFAULT now(),
    PRIMARY KEY (learner_id, question_id)
);
-- Lists by page ("which questions are on page 120?") read every row of a learner; the primary key covers that.
