/// <reference types="@types/google.maps" />
import { useEffect, useRef, useState } from 'react';
import { loadPlacesLibrary } from '../../lib/GoogleMapsServices';

type Places = google.maps.PlacesLibrary;

export function usePlacesSuggestions(query: string, enabled: boolean, library: Places | null) {
  const [results, setResults] = useState<{ query: string; suggestions: google.maps.places.AutocompleteSuggestion[] } | null>(null);
  const token = useRef<google.maps.places.AutocompleteSessionToken>();

  useEffect(() => {
    if (!library || !enabled || query.trim().length < 2) {
      token.current = undefined;
      return;
    }
    let valid = true;
    const timeout = window.setTimeout(() => {
      token.current ??= new library.AutocompleteSessionToken();
      void library.AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: query, sessionToken: token.current })
        .then(({ suggestions }) => { if (valid) setResults({ query, suggestions }); })
        .catch(() => { if (valid) setResults(null); });
    }, 250);
    return () => { valid = false; window.clearTimeout(timeout); };
  }, [enabled, library, query]);

  return enabled && results?.query === query ? results.suggestions : [];
}

export function usePlacesLibrary() {
  const [library, setLibrary] = useState<Places | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let valid = true;
    void loadPlacesLibrary().then(places => { if (valid) setLibrary(places); })
      .catch(() => { if (valid) setError(true); });
    return () => { valid = false; };
  }, []);
  return { library, error };
}
