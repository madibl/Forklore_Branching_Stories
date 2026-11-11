-- Demo data: 3 users, 5 tags and 13 stories, from a 17-chapter branching story with merges and a loop down to
-- an empty one, so the story page, the graph and the editor can be tried on every shape.
-- Every demo user logs in with the password "demo1234".
-- Chapter text is Markdown (the editor shows it as bold, italic, headings and lists).
-- Safe to re-run: it first removes anything owned by the demo users, then re-inserts it.
-- Run it with database/seed.sh, which also makes sure the node and edge tables exist.
--
-- Chapter titles are unique within a story, so the choices between chapters are written by title
-- and looked up, rather than by juggling an id variable per chapter.

-- ---------------------------------------------------------------- clean up old demo data
UPDATE stories SET start_node_id = NULL
    WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol'));
DELETE FROM story_edges WHERE story_id IN
    (SELECT id FROM stories WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol')));
DELETE FROM story_nodes WHERE story_id IN
    (SELECT id FROM stories WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol')));
DELETE FROM story_tags WHERE story_id IN
    (SELECT id FROM stories WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol')));
DELETE FROM collaborators WHERE story_id IN
    (SELECT id FROM stories WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol')))
    OR user_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol'));
DELETE FROM stories WHERE owner_id IN (SELECT id FROM users WHERE username IN ('alice', 'bob', 'carol'));
DELETE FROM users WHERE username IN ('alice', 'bob', 'carol');

-- ---------------------------------------------------------------- users
-- password_hash is the BCrypt hash of "demo1234".
INSERT INTO users (username, email, password_hash, created_at, updated_at) VALUES
    ('alice', 'alice@example.com', '$2y$10$th/.YNZKmqCrcyGkXI75y.sqDCx.fRb.48SfKnWStXmvjrymWzNpS', NOW(), NOW()),
    ('bob',   'bob@example.com',   '$2y$10$th/.YNZKmqCrcyGkXI75y.sqDCx.fRb.48SfKnWStXmvjrymWzNpS', NOW(), NOW()),
    ('carol', 'carol@example.com', '$2y$10$th/.YNZKmqCrcyGkXI75y.sqDCx.fRb.48SfKnWStXmvjrymWzNpS', NOW(), NOW());

SET @alice = (SELECT id FROM users WHERE username = 'alice');
SET @bob   = (SELECT id FROM users WHERE username = 'bob');
SET @carol = (SELECT id FROM users WHERE username = 'carol');

-- ================================================================ story 1: Alice, published
-- 17 chapters over four levels, five endings. "The lamp room" has four ways in, "The sea cave"
-- and "Ending: Adrift" have two each, and the cellar and the tunnel lead back to each other.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@alice, 'The Lighthouse Keeper',
        'A storm, a silent lighthouse and a keeper who is nowhere to be found. Five endings, and a lamp room you can reach four ways.',
        'published', 'public', NOW(), NOW());
SET @s1 = LAST_INSERT_ID();

INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at) VALUES
    (@s1, @alice, 'Arrival',
'You reach the island as the storm rolls in.

The lighthouse door hangs open and the **lamp is dark**. Somewhere above you, a bell tolls once.

There are three ways to go:

- up the *spiral stairs*
- down into the cellar
- along the cliff path', NOW(), NOW()),
    (@s1, @alice, 'Climb the tower',
'The spiral stairs creak under you. Halfway up, you hear footsteps overhead, slow and deliberate.

A storm window lets in the wind. Above it, a light flickers.', NOW(), NOW()),
    (@s1, @bob, 'Explore the cellar',
'Damp stone steps lead to a cellar full of crates, and **one locked trunk**.

Behind the crates a cold draft is blowing from a gap in the wall.', NOW(), NOW()),
    (@s1, @alice, 'Cliff path',
'The path hugs the cliff and the wind tears at your coat. Below, waves break over black rocks.

Far above, a figure moves behind the glass of the lamp room.', NOW(), NOW()),
    (@s1, @alice, 'The lamp room',
'The keeper is here, tending the lamp. "You are just in time," he says. "Help me light it."

Out on the water, *something* is moving toward the rocks.', NOW(), NOW()),
    (@s1, @bob, 'The storm window',
'Through the rain you can make out the lights of a ship, heading straight for the reef.

A signal lantern hangs on a hook beside you.', NOW(), NOW()),
    (@s1, @bob, 'The hidden journal',
'Inside the trunk is a journal. Its last entry is underlined twice.

## 14 November

> The ship never reaches the shore. It never has. Do not let them light the lamp.', NOW(), NOW()),
    (@s1, @alice, 'The cold tunnel',
'A narrow tunnel runs from the cellar toward the sea. The walls are slick, and the air smells of salt and old rope.

Ahead, you can hear water.', NOW(), NOW()),
    (@s1, @alice, 'The keeper answers',
'Your shout is swallowed by the wind, but a lantern swings in the window above. A voice calls down: "Come up! The door is open!"', NOW(), NOW()),
    (@s1, @bob, 'The shore',
'A small shingle beach, littered with wreckage from older storms. A dinghy is tied to a post, and the tide is pulling at the rope.

Along the rocks to the east, a dark opening leads into the cliff.', NOW(), NOW()),
    (@s1, @bob, 'A warning from the sea',
'You read the last page again, then once more. The handwriting is the keeper''s.

If the journal is right, lighting the lamp is the **one thing** you must not do. But the keeper does not know that.', NOW(), NOW()),
    (@s1, @alice, 'The sea cave',
'The tunnel opens into a cave where the tide slaps against a small stone dock. A boat is moored there.

On the dock sits an iron-bound chest, still dripping.', NOW(), NOW()),
    (@s1, @alice, 'Ending: The beacon',
'Together you light the lamp. The beam sweeps the water, and the ship turns away from the reef with moments to spare.

By morning the storm has passed. The keeper hands you a mug of tea and says, "Stay as long as you like."

**The End.**', NOW(), NOW()),
    (@s1, @bob, 'Ending: The wreck',
'The lamp shatters. For a moment there is only the sound of the storm.

Then the ship finds the reef anyway.

**The End.**', NOW(), NOW()),
    (@s1, @bob, 'Ending: Silence',
'You do nothing. The ship''s lights drift closer, then flicker out one by one.

In the morning the lighthouse is empty, and no one remembers a keeper.

**The End.**', NOW(), NOW()),
    (@s1, @alice, 'Ending: Smuggler gold',
'The chest is full of coins stamped with a crown that no longer exists.

You leave the island on the smugglers'' boat as the sun comes up, richer than you have ever been, and not once do you look back at the lighthouse.

**The End.**', NOW(), NOW()),
    (@s1, @bob, 'Ending: Adrift',
'The current takes you out past the reef before you can turn around. The island shrinks behind you until the lamp is only a point of light.

Then it goes out.

**The End.**', NOW(), NOW());

UPDATE stories SET start_node_id = (SELECT id FROM story_nodes WHERE story_id = @s1 AND title = 'Arrival')
    WHERE id = @s1;

INSERT INTO story_edges (story_id, from_node_id, to_node_id, label, display_order)
SELECT @s1, f.id, t.id, e.label, e.display_order
FROM (
    SELECT 'Arrival' AS from_title, 'Climb the tower' AS to_title, 'Climb the stairs' AS label, 0 AS display_order
    UNION ALL SELECT 'Arrival', 'Explore the cellar', 'Check the cellar', 1
    UNION ALL SELECT 'Arrival', 'Cliff path', 'Follow the cliff path', 2
    UNION ALL SELECT 'Climb the tower', 'The lamp room', 'Keep climbing', 0
    UNION ALL SELECT 'Climb the tower', 'The storm window', 'Look out of the storm window', 1
    UNION ALL SELECT 'Explore the cellar', 'The hidden journal', 'Pick the lock on the trunk', 0
    UNION ALL SELECT 'Explore the cellar', 'The cold tunnel', 'Follow the cold draft', 1
    UNION ALL SELECT 'Cliff path', 'The keeper answers', 'Shout for the keeper', 0
    UNION ALL SELECT 'Cliff path', 'The shore', 'Scramble down to the shore', 1
    UNION ALL SELECT 'The hidden journal', 'Climb the tower', 'Take the journal upstairs', 0
    UNION ALL SELECT 'The hidden journal', 'A warning from the sea', 'Read the final entry again', 1
    UNION ALL SELECT 'The cold tunnel', 'The sea cave', 'Follow the tunnel to the sea', 0
    UNION ALL SELECT 'The cold tunnel', 'Explore the cellar', 'Turn back to the cellar', 1
    UNION ALL SELECT 'The storm window', 'The lamp room', 'Run to the lamp room and signal the ship', 0
    UNION ALL SELECT 'The storm window', 'Ending: Silence', 'Watch the ship and do nothing', 1
    UNION ALL SELECT 'The keeper answers', 'The lamp room', 'Follow his voice up to the lamp', 0
    UNION ALL SELECT 'A warning from the sea', 'The lamp room', 'Warn the keeper', 0
    UNION ALL SELECT 'The shore', 'Ending: Adrift', 'Take the dinghy out', 0
    UNION ALL SELECT 'The shore', 'The sea cave', 'Wade along the rocks to the cave', 1
    UNION ALL SELECT 'The sea cave', 'Ending: Smuggler gold', 'Open the smugglers chest', 0
    UNION ALL SELECT 'The sea cave', 'Ending: Adrift', 'Push off in the smugglers boat', 1
    UNION ALL SELECT 'The lamp room', 'Ending: The beacon', 'Light the lamp together', 0
    UNION ALL SELECT 'The lamp room', 'Ending: The wreck', 'Smash the lamp', 1
) e
JOIN story_nodes f ON f.story_id = @s1 AND f.title = e.from_title
JOIN story_nodes t ON t.story_id = @s1 AND t.title = e.to_title;

INSERT INTO collaborators (story_id, user_id, role) VALUES
    (@s1, @bob,   'editor'),
    (@s1, @carol, 'viewer');

-- ================================================================ story 2: Bob, draft
-- 11 chapters. "Pod bay" has four ways in. One chapter ("Rescue ETA") is still empty, as a
-- chapter is right after it is created.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@bob, 'Escape from Orbital Station 9',
        'The station is losing air and you have one escape pod to find. Work in progress.',
        'draft', 'private', NOW(), NOW());
SET @s2 = LAST_INSERT_ID();

INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at) VALUES
    (@s2, @bob, 'Alarm',
'Red lights flash. A calm voice announces a **hull breach** in the engine bay.

You have maybe ten minutes of air.', NOW(), NOW()),
    (@s2, @bob, 'Engine bay',
'The door is jammed. Through the window you can see the breach, a ragged hole with the stars turning slowly behind it.

Everything loose in the room is being pulled toward it.', NOW(), NOW()),
    (@s2, @alice, 'Comms console',
'The console is still live. Three options blink on the screen:

1. Call for rescue
2. Open the pod bay lock remotely
3. Wipe the logs', NOW(), NOW()),
    (@s2, @alice, 'Pod bay',
'The pod bay is one deck down. Only **one pod** is left, and its hatch is already open.', NOW(), NOW()),
    (@s2, @bob, 'Sealed bulkhead',
'You wrestle the emergency shutter across the breach. The roar stops. The air stops leaving.

Your ears pop. For the first time in minutes you can hear yourself breathe.', NOW(), NOW()),
    (@s2, @bob, 'The bridge',
'The bridge is dark, lit only by a map of the station with a dozen red sections.

The main reactor is overheating. You could reroute power, or run.', NOW(), NOW()),
    (@s2, @alice, 'Rescue ETA',
'', NOW(), NOW()),
    (@s2, @bob, 'Launch',
'The pod shudders free of the station and drifts toward the blue planet below.

The controls offer two choices, and neither is safe.', NOW(), NOW()),
    (@s2, @bob, 'Ending: Landing',
'The pod hits the atmosphere like a fist. You are shaken, scorched and alive when the parachutes open over the sea.

**The End.**', NOW(), NOW()),
    (@s2, @alice, 'Ending: Rescued',
'Hours later a cutter docks with the pod. A medic wraps you in a foil blanket and says, "You are the only one we found."

**The End.**', NOW(), NOW()),
    (@s2, @bob, 'Ending: The station lives',
'The reactor settles. The red sections on the map go amber, then green.

By the time the rescue crews arrive, you have already put the kettle on.

**The End.**', NOW(), NOW());

UPDATE stories SET start_node_id = (SELECT id FROM story_nodes WHERE story_id = @s2 AND title = 'Alarm')
    WHERE id = @s2;

INSERT INTO story_edges (story_id, from_node_id, to_node_id, label, display_order)
SELECT @s2, f.id, t.id, e.label, e.display_order
FROM (
    SELECT 'Alarm' AS from_title, 'Engine bay' AS to_title, 'Run to the engine bay' AS label, 0 AS display_order
    UNION ALL SELECT 'Alarm', 'Pod bay', 'Head straight for the pods', 1
    UNION ALL SELECT 'Alarm', 'Comms console', 'Check the comms console', 2
    UNION ALL SELECT 'Engine bay', 'Sealed bulkhead', 'Drag the emergency shutter across', 0
    UNION ALL SELECT 'Engine bay', 'Pod bay', 'Give up and run', 1
    UNION ALL SELECT 'Comms console', 'Rescue ETA', 'Call for rescue', 0
    UNION ALL SELECT 'Comms console', 'Pod bay', 'Open the pod bay lock', 1
    UNION ALL SELECT 'Sealed bulkhead', 'The bridge', 'Make your way to the bridge', 0
    UNION ALL SELECT 'The bridge', 'Ending: The station lives', 'Reroute power from the reactor', 0
    UNION ALL SELECT 'The bridge', 'Pod bay', 'Abandon the bridge', 1
    UNION ALL SELECT 'Rescue ETA', 'Ending: Rescued', 'Wait it out', 0
    UNION ALL SELECT 'Pod bay', 'Launch', 'Launch the pod', 0
    UNION ALL SELECT 'Launch', 'Ending: Landing', 'Aim for the planet', 0
    UNION ALL SELECT 'Launch', 'Ending: Rescued', 'Drift and wait to be found', 1
) e
JOIN story_nodes f ON f.story_id = @s2 AND f.title = e.from_title
JOIN story_nodes t ON t.story_id = @s2 AND t.title = e.to_title;

INSERT INTO collaborators (story_id, user_id, role) VALUES
    (@s2, @alice, 'editor'),
    (@s2, @carol, 'viewer');

-- ================================================================ story 3: Carol, published, unlisted
-- 9 chapters, no collaborators. "Friend" has three ways in.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@carol, 'The Dragon''s Bargain',
        'A dragon offers you one wish. Everything has a price.',
        'published', 'unlisted', NOW(), NOW());
SET @s3 = LAST_INSERT_ID();

INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at) VALUES
    (@s3, @carol, 'The cave',
'You find the dragon asleep on a hill of gold. One eye opens.

"Speak," it says.', NOW(), NOW()),
    (@s3, @carol, 'Wish for gold',
'The gold is yours, and so is the dragon''s curse: you can **never leave the cave**.', NOW(), NOW()),
    (@s3, @carol, 'Wish for friendship',
'The dragon laughs, then offers you a seat by the fire. It has not had company in *centuries*.', NOW(), NOW()),
    (@s3, @carol, 'Offer a riddle',
'"A riddle?" The dragon''s tail stops thumping. "Nobody has asked me for a riddle in four hundred years."

You clear your throat.', NOW(), NOW()),
    (@s3, @carol, 'A memory in the fire',
'In the embers you see the dragon as it once was, wings wide over a green valley, before the knights, before the cave.

"I would give all this gold," it says quietly, "to see the sky again."', NOW(), NOW()),
    (@s3, @carol, 'Ending: Trapped',
'You pile the gold into a throne and sit on it. The cave mouth closes behind you like a hand.

**The End.**', NOW(), NOW()),
    (@s3, @carol, 'Ending: The hearth',
'You stay. Years pass in the glow of the fire, and the dragon tells you every story it has ever known.

**The End.**', NOW(), NOW()),
    (@s3, @carol, 'Ending: Open skies',
'With a word, the curse that holds the dragon breaks. It leaps into the sky with a roar you feel in your teeth.

It circles once, drops a single gold coin at your feet, and is gone.

**The End.**', NOW(), NOW()),
    (@s3, @carol, 'Ending: Wits',
'The dragon is still thinking when you quietly fill your pockets and slip out into the dawn.

**The End.**', NOW(), NOW());

UPDATE stories SET start_node_id = (SELECT id FROM story_nodes WHERE story_id = @s3 AND title = 'The cave')
    WHERE id = @s3;

INSERT INTO story_edges (story_id, from_node_id, to_node_id, label, display_order)
SELECT @s3, f.id, t.id, e.label, e.display_order
FROM (
    SELECT 'The cave' AS from_title, 'Wish for gold' AS to_title, 'Ask for riches' AS label, 0 AS display_order
    UNION ALL SELECT 'The cave', 'Wish for friendship', 'Ask for a friend', 1
    UNION ALL SELECT 'The cave', 'Offer a riddle', 'Offer a riddle instead', 2
    UNION ALL SELECT 'Wish for gold', 'Ending: Trapped', 'Try to leave with the gold', 0
    UNION ALL SELECT 'Wish for gold', 'Wish for friendship', 'Offer to share it with the dragon', 1
    UNION ALL SELECT 'Wish for friendship', 'A memory in the fire', 'Ask about the dragon''s past', 0
    UNION ALL SELECT 'Wish for friendship', 'Ending: The hearth', 'Stay by the fire', 1
    UNION ALL SELECT 'Offer a riddle', 'Wish for friendship', 'The dragon laughs and invites you to sit', 0
    UNION ALL SELECT 'Offer a riddle', 'Ending: Wits', 'The dragon is stumped', 1
    UNION ALL SELECT 'A memory in the fire', 'Ending: Open skies', 'Free the dragon', 0
    UNION ALL SELECT 'A memory in the fire', 'Ending: The hearth', 'Keep its secret', 1
) e
JOIN story_nodes f ON f.story_id = @s3 AND f.title = e.from_title
JOIN story_nodes t ON t.story_id = @s3 AND t.title = e.to_title;

-- ================================================================ story 4: Carol, draft, a long chain
-- 15 chapters in a row, with side rooms that rejoin the corridor further on, so the graph is taller
-- than the screen and the graph panel has to scroll.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@carol, 'The Endless Corridor',
        'Every door opens onto another door. Use it to try out a very tall graph.',
        'draft', 'private', NOW(), NOW());
SET @s4 = LAST_INSERT_ID();

INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at) VALUES
    (@s4, @carol, 'Door 1', 'You wake in a corridor with a single door at each end. The one ahead is unlocked.', NOW(), NOW()),
    (@s4, @carol, 'Door 2', 'The next corridor is identical. A **faint ticking** comes from somewhere ahead.', NOW(), NOW()),
    (@s4, @carol, 'Door 3', 'The ticking is louder. Scratched into the wall: *keep going*.', NOW(), NOW()),
    (@s4, @carol, 'Door 4', 'This door has a keyhole at eye height, and light shines through it.', NOW(), NOW()),
    (@s4, @carol, 'Side room A', 'A small room with a desk, a clock and a note that says "You are not the first."', NOW(), NOW()),
    (@s4, @carol, 'Door 5', 'Another corridor. The floor is warm.', NOW(), NOW()),
    (@s4, @carol, 'Door 6', 'Halfway down, the lights go out, then come back on with the corridor reversed.', NOW(), NOW()),
    (@s4, @carol, 'Door 7', 'The ticking has stopped. That is somehow worse.', NOW(), NOW()),
    (@s4, @carol, 'Door 8', 'Another keyhole. This time, something looks back.', NOW(), NOW()),
    (@s4, @carol, 'Side room B', 'A room full of doors, all of them small, and all of them ticking.', NOW(), NOW()),
    (@s4, @carol, 'Door 9', 'You find your own footprints in the dust, leading the way you are going.', NOW(), NOW()),
    (@s4, @carol, 'Door 10', 'The corridor narrows until you have to turn sideways.', NOW(), NOW()),
    (@s4, @carol, 'Door 11', 'A draft. Real air, from outside, at last.', NOW(), NOW()),
    (@s4, @carol, 'Door 12', 'The last door has no handle, only a note: "Knock."', NOW(), NOW()),
    (@s4, @carol, 'Ending: Daylight', 'You knock. The door opens onto an ordinary street on an ordinary morning.

Behind you, the corridor is gone.

**The End.**', NOW(), NOW());

UPDATE stories SET start_node_id = (SELECT id FROM story_nodes WHERE story_id = @s4 AND title = 'Door 1')
    WHERE id = @s4;

INSERT INTO story_edges (story_id, from_node_id, to_node_id, label, display_order)
SELECT @s4, f.id, t.id, e.label, e.display_order
FROM (
    SELECT 'Door 1' AS from_title, 'Door 2' AS to_title, 'Open the door ahead' AS label, 0 AS display_order
    UNION ALL SELECT 'Door 2', 'Door 3', 'Keep walking', 0
    UNION ALL SELECT 'Door 3', 'Door 4', 'Follow the ticking', 0
    UNION ALL SELECT 'Door 4', 'Door 5', 'Ignore the keyhole', 0
    UNION ALL SELECT 'Door 4', 'Side room A', 'Look through the keyhole', 1
    UNION ALL SELECT 'Side room A', 'Door 6', 'Slip out the far door', 0
    UNION ALL SELECT 'Door 5', 'Door 6', 'Walk on', 0
    UNION ALL SELECT 'Door 6', 'Door 7', 'Push through the dark', 0
    UNION ALL SELECT 'Door 7', 'Door 8', 'Keep going', 0
    UNION ALL SELECT 'Door 8', 'Door 9', 'Turn away from the keyhole', 0
    UNION ALL SELECT 'Door 8', 'Side room B', 'Look back through the keyhole', 1
    UNION ALL SELECT 'Side room B', 'Door 10', 'Crawl through the smallest door', 0
    UNION ALL SELECT 'Door 9', 'Door 10', 'Follow the footprints', 0
    UNION ALL SELECT 'Door 10', 'Door 11', 'Turn sideways and squeeze on', 0
    UNION ALL SELECT 'Door 11', 'Door 12', 'Follow the draft', 0
    UNION ALL SELECT 'Door 12', 'Ending: Daylight', 'Knock', 0
) e
JOIN story_nodes f ON f.story_id = @s4 AND f.title = e.from_title
JOIN story_nodes t ON t.story_id = @s4 AND t.title = e.to_title;

-- ================================================================ story 5: Alice, draft, only an opening chapter
-- A story just started: one chapter, nothing to branch to yet.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@alice, 'Midnight at the Museum',
        'The night guard hears footsteps in the empty east wing.',
        'draft', 'private', NOW(), NOW());
SET @s5 = LAST_INSERT_ID();

INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at) VALUES
    (@s5, @alice, 'The east wing',
'It is **11:58 p.m.** and the east wing is supposed to be empty.

Somewhere past the Egyptian gallery, a floorboard creaks. Then another.', NOW(), NOW());

UPDATE stories SET start_node_id = (SELECT id FROM story_nodes WHERE story_id = @s5 AND title = 'The east wing')
    WHERE id = @s5;

-- ================================================================ story 6: Bob, draft, no chapters at all
-- A brand new story, to try "Add opening chapter".
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at)
VALUES (@bob, 'Untitled Adventure', NULL, 'draft', 'private', NOW(), NOW());

-- ================================================================ tags and discovery stories
-- A fixed set of tags. Tags are shared by every user, so they are added only if missing and are
-- never deleted by the clean-up above.
INSERT IGNORE INTO tags (name) VALUES ('fantasy'), ('mystery'), ('sci-fi'), ('horror'), ('romance');

-- Public, published stories from different owners, so the discovery page, search and tag filters
-- have something to find. Each has a single opening chapter.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at) VALUES
    (@bob,   'Signal from Kepler',        'A deep-space listening post picks up a message that repeats our own voice.', 'published', 'public', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
    (@carol, 'The Clockmaker''s Daughter', 'A romance in a town where every clock runs a minute behind the truth.',      'published', 'public', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
    (@alice, 'Whispers in the Vents',     'A night shift, a ventilation shaft and something that knows your name.',     'published', 'public', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY),
    (@carol, 'The Orchard Murders',       'Three apple pickers, one missing ladder and a village that will not talk.',  'published', 'public', NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 4 DAY);

-- Stories that must stay out of discovery: public but still a draft, public but archived,
-- published but private, and published but unlisted. Each carries a tag so a tag filter would
-- expose a leak.
INSERT INTO stories (owner_id, title, description, status, visibility, created_at, updated_at) VALUES
    (@bob,   'Hidden Draft Fantasy',      'Public, but still a draft.',                'draft',     'public',   NOW(), NOW()),
    (@alice, 'Archived Space Opera',      'Public, but archived by its author.',       'archived',  'public',   NOW(), NOW()),
    (@carol, 'Private Ghost Story',       'Published, but private to its owner.',      'published', 'private',  NOW(), NOW());

-- Tag the stories by title. The Lighthouse Keeper (alice) is public and published.
INSERT INTO story_tags (story_id, tag_id)
SELECT s.id, t.id
FROM (
    SELECT 'The Lighthouse Keeper' AS story_title, 'mystery' AS tag_name
    UNION ALL SELECT 'The Lighthouse Keeper', 'horror'
    UNION ALL SELECT 'Signal from Kepler', 'sci-fi'
    UNION ALL SELECT 'Signal from Kepler', 'mystery'
    UNION ALL SELECT 'The Clockmaker''s Daughter', 'romance'
    UNION ALL SELECT 'The Clockmaker''s Daughter', 'fantasy'
    UNION ALL SELECT 'Whispers in the Vents', 'horror'
    UNION ALL SELECT 'The Orchard Murders', 'mystery'
    UNION ALL SELECT 'The Dragon''s Bargain', 'fantasy'
    UNION ALL SELECT 'Hidden Draft Fantasy', 'fantasy'
    UNION ALL SELECT 'Archived Space Opera', 'sci-fi'
    UNION ALL SELECT 'Private Ghost Story', 'horror'
) x
JOIN stories s ON s.title = x.story_title
    AND s.owner_id IN (@alice, @bob, @carol)
JOIN tags t ON t.name = x.tag_name;

-- One chapter each for the stories above that can be read, so a card opens to something.
INSERT INTO story_nodes (story_id, author_id, title, content, created_at, updated_at)
SELECT s.id, s.owner_id, 'Opening', CONCAT('This is the first chapter of **', s.title, '**.'), NOW(), NOW()
FROM stories s
WHERE s.owner_id IN (@alice, @bob, @carol)
    AND s.title IN ('Signal from Kepler', 'The Clockmaker''s Daughter', 'Whispers in the Vents',
                    'The Orchard Murders', 'Hidden Draft Fantasy', 'Archived Space Opera',
                    'Private Ghost Story');

UPDATE stories s
    SET s.start_node_id = (SELECT n.id FROM story_nodes n WHERE n.story_id = s.id AND n.title = 'Opening')
    WHERE s.owner_id IN (@alice, @bob, @carol) AND s.start_node_id IS NULL
        AND EXISTS (SELECT 1 FROM story_nodes n WHERE n.story_id = s.id AND n.title = 'Opening');
