-- New payout kinds (own file: new enum values can't be used in the same transaction that adds them).
alter type payout_kind add value if not exists 'advance';     -- money paid ahead; taken out of the payee's next payout
alter type payout_kind add value if not exists 'backcharge';  -- sub owes for damage; taken out of their next payout
