import { Autocomplete, Chip, FormHelperText, TextField } from '@mui/material'

import { useTags } from '../TagFilter/useTags'

/**
 * Field for choosing tags for a story. Shows the available tags and lets the user select and
 * deselect several. If the tags cannot be loaded, a message is shown under the field instead.
 *
 * @param value the names of the selected tags
 * @param onChange called with the new list of selected tag names
 * @param disabled true while the story is being saved
 */
function TagPicker({ value, onChange, disabled = false }) {
  const { tags, error } = useTags()

  return (
    <>
      <Autocomplete
        multiple
        id="story-tags"
        options={tags.map((tag) => tag.name)}
        value={value}
        onChange={(event, selected) => onChange(selected)}
        disabled={disabled}
        renderValue={(selected, getItemProps) => selected.map((name, index) => {
          const { key, ...itemProps } = getItemProps({ index })
          return <Chip key={key} size="small" label={name} {...itemProps} />
        })}
        renderInput={(params) => <TextField {...params} label="Tags" />}
      />
      {error && <FormHelperText error>{error}</FormHelperText>}
    </>
  )
}

export default TagPicker
