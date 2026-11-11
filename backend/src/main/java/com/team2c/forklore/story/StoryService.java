package com.team2c.forklore.story;

import com.team2c.forklore.collaborator.CollaboratorRole;
import com.team2c.forklore.tag.Tag;
import com.team2c.forklore.tag.TagRepository;
import com.team2c.forklore.user.UserRepository;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Performs story listing and editing operations. */
@Service
public class StoryService {

    /** Longest title the {@code stories.title} column can hold. */
    private static final int MAX_TITLE_LENGTH = 1000;

    private final StoryRepository stories;
    private final UserRepository users;
    private final StoryAuthorizationService authorization;
    private final TagRepository tags;

    /**
     * Creates a new story service.
     *
     * @param stories the repository for managing stories
     * @param users the repository for managing users
     * @param authorization the service for checking story permissions
     * @param tags the repository for looking up tags
     */
    public StoryService(StoryRepository stories, UserRepository users,
            StoryAuthorizationService authorization, TagRepository tags) {
        this.stories = stories;
        this.users = users;
        this.authorization = authorization;
        this.tags = tags;
    }

    /**
     * Lists all stories a user owns or collaborates on.
     *
     * @param userId the user's id
     * @return the list of stories, sorted by last updated time (most recent first)
     */
    @Transactional(readOnly = true)
    public List<StorySummary> listForUser(Long userId) {
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }

        Map<Long, StorySummary> byStoryId = new LinkedHashMap<>();
        for (Story story : stories.findByOwnerId(userId)) {
            byStoryId.put(story.getId(), StorySummary.of(story, "owner"));
        }
        for (Object[] row : stories.findCollaboratingStories(userId)) {
            Story story = (Story) row[0];
            CollaboratorRole role = (CollaboratorRole) row[1];
            byStoryId.putIfAbsent(story.getId(),
                    StorySummary.of(story, role.name().toLowerCase()));
        }

        return byStoryId.values().stream()
                .sorted(Comparator.comparing(StorySummary::updatedAt).reversed())
                .toList();
    }

    /**
     * Creates a new story.
     *
     * @param userId the user's id
     * @param requestedTitle the requested title for the story
     * @param description the story's description
     * @param requestedVisibility the requested visibility for the story
     * @return the created story summary
     */
    @Transactional
    public StorySummary create(Long userId, String requestedTitle, String description,
            StoryVisibility requestedVisibility) {
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        String title = requestedTitle == null ? "" : requestedTitle.strip();
        if (title.isEmpty() || title.length() > MAX_TITLE_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Title is required and must be at most " + MAX_TITLE_LENGTH + " characters");
        }

        StoryVisibility visibility =
                requestedVisibility == null ? StoryVisibility.PRIVATE : requestedVisibility;
        Story saved = stories.save(new Story(userId, title, description, visibility));
        return StorySummary.of(saved, "owner");
    }

    /**
     * Updates an existing story.
     *
     * @param userId the user's id
     * @param storyId the story's id
     * @param requestedTitle the requested title for the story
     * @param description the story's description
     * @param status the story's status
     * @return the updated story summary
     */
    @Transactional
    public StorySummary update(Long userId, Long storyId, String requestedTitle,
            String description, StoryStatus status) {
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        Story story = authorization.requireEditAccess(storyId, userId);
        String role = story.getOwnerId().equals(userId) ? "owner" : "editor";

        String title = requestedTitle == null ? "" : requestedTitle.strip();
        if (title.isEmpty() || title.length() > MAX_TITLE_LENGTH || status == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Title and status are required, and the title must be at most "
                            + MAX_TITLE_LENGTH + " characters");
        }

        story.edit(title, description, status);
        return StorySummary.of(stories.saveAndFlush(story), role);
    }

    /**
     * Replaces the tags on a story. Only existing tags can be used.
     *
     * @param userId the user making the change
     * @param storyId the story's id
     * @param tagNames the names of the tags the story should have; empty removes all tags
     * @return the updated story summary
     * @throws ResponseStatusException with 404 if the user or story does not exist, 403 if the
     *     user is not the owner or an editor, or 400 if the list is missing or names a tag
     *     that does not exist
     */
    @Transactional
    public StorySummary setTags(Long userId, Long storyId, List<String> tagNames) {
        if (!users.existsById(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found");
        }
        Story story = authorization.requireEditAccess(storyId, userId);
        String role = story.getOwnerId().equals(userId) ? "owner" : "editor";
        if (tagNames == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "tags is required");
        }

        Map<String, Tag> available = new LinkedHashMap<>();
        for (Tag tag : tags.findAll()) {
            available.put(tag.getName().toLowerCase(Locale.ROOT), tag);
        }
        Set<Tag> chosen = new HashSet<>();
        for (String name : tagNames) {
            Tag tag = name == null ? null : available.get(name.strip().toLowerCase(Locale.ROOT));
            if (tag == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Unknown tag: " + name);
            }
            chosen.add(tag);
        }

        story.setTags(chosen);
        return StorySummary.of(stories.saveAndFlush(story), role);
    }

    /**
     * Finds a story by its ID.
     *
     * @param storyId the story's id
     * @return the story, or empty if not found
     */
    @Transactional(readOnly = true)
    public Story findById(Long storyId, Long userId) {
        return authorization.requireReadAccess(storyId, userId);
    }
}
