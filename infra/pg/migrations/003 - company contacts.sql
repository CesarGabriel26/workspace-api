ALTER TABLE companies
    ADD COLUMN contacts TEXT[] NOT NULL DEFAULT '{}';