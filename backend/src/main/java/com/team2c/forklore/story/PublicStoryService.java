package com.team2c.forklore.story;

import com.team2c.forklore.tag.Tag;
import com.team2c.forklore.user.User;
import com.team2c.forklore.user.UserRepository;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Lists the stories that anyone logged in can discover. */
@Service
public class PublicStoryService {

    /** Page size used when the client does not ask for one. */
    static final int DEFAULT_PAGE_SIZE = 20;

    /** Largest page size the server will return; bigger requests are shortened to this. */
    static final int MAX_PAGE_SIZE = 50;

    private final StoryRepository stories;
    private final UserRepository users;

    /**
     * Creates the service. Spring supplies the arguments automatically.
     *
     * @param stories the repository for reading stories
     * @param users the repository for looking up owner usernames
     */
    public PublicStoryService(StoryRepository stories, UserRepository users) {
        this.stories = stories;
        this.users = users;
    }

    /**
     * Lists public, published stories, newest update first, optionally narrowed by text and tags.
     * Private, unlisted, draft and archived stories are never returned.
     *
     * @param query text to look for in the title or description, ignoring case; null or blank
     *     means no text filter
     * @param tagNames tag names, ignoring case; a story must have all of them. Null or empty
     *     means no tag filter
     * @param page the zero-based page number, or null for the first page
     * @param size the page size, or null for the default; sizes above the maximum are shortened
     * @return one page of story cards
     * @throws ResponseStatusException with 400 if the page is negative or the size is below 1
     */
    @Transactional(readOnly = true)
    public StoryCardPage browse(String query, List<String> tagNames, Integer page,
            Integer size) {
        int pageNumber = page == null ? 0 : page;
        int pageSize = size == null ? DEFAULT_PAGE_SIZE : size;
        if (pageNumber < 0 || pageSize < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "page must be 0 or more and size must be at least 1");
        }
        pageSize = Math.min(pageSize, MAX_PAGE_SIZE);

        Set<String> wantedTags = new LinkedHashSet<>();
        if (tagNames != null) {
            for (String name : tagNames) {
                if (name != null && !name.isBlank()) {
                    wantedTags.add(name.strip().toLowerCase(Locale.ROOT));
                }
            }
        }
        // The query needs a non-empty list even when the tag filter is off
        List<String> tagFilter = wantedTags.isEmpty() ? List.of("") : List.copyOf(wantedTags);

        Page<Story> found = stories.searchPublished(toLikePattern(query), tagFilter,
                wantedTags.size(), PageRequest.of(pageNumber, pageSize,
                        Sort.by(Sort.Order.desc("updatedAt"), Sort.Order.desc("id"))));
        return toCardPage(found);
    }

    /**
     * Turns the search text into a lower-case LIKE pattern that matches it anywhere, treating
     * {@code %}, {@code _} and {@code !} in the text as ordinary characters.
     */
    private static String toLikePattern(String query) {
        if (query == null || query.isBlank()) {
            return "%";
        }
        String escaped = query.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return "%" + escaped + "%";
    }

    /** Converts a page of stories to a page of cards, looking up owner usernames in one query. */
    private StoryCardPage toCardPage(Page<Story> found) {
        Set<Long> ownerIds = found.stream().map(Story::getOwnerId).collect(Collectors.toSet());
        Map<Long, String> usernames = new HashMap<>();
        for (User owner : users.findAllById(ownerIds)) {
            usernames.put(owner.getId(), owner.getUsername());
        }
        List<StoryCard> cards = found.stream()
                .map(story -> new StoryCard(story.getId(), story.getTitle(),
                        story.getDescription(), usernames.get(story.getOwnerId()),
                        story.getTags().stream().map(Tag::getName).sorted().toList(),
                        story.getUpdatedAt()))
                .toList();
        return new StoryCardPage(cards, found.getNumber(), found.getSize(),
                found.getTotalElements(), found.getTotalPages());
    }
}
