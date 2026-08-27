export function applyProfileContentIfChanged(
  nameElement,
  imageElement,
  profile,
) {
  let writes = 0;
  if (nameElement.textContent !== profile.displayName) {
    nameElement.textContent = profile.displayName;
    writes += 1;
  }
  if (imageElement.getAttribute("src") !== profile.profileImageUrl) {
    imageElement.setAttribute("src", profile.profileImageUrl);
    writes += 1;
  }
  return writes;
}
