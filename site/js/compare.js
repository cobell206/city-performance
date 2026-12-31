// City comparisons for the six topics with comparable figures.
import { views } from './router.js';
import { rememberCity } from './compare/selection.js';
import { comparisonPage } from './compare/page.js';
import { budget } from './compare/budget.js';
import { crime } from './compare/crime.js';
import { schools } from './compare/schools.js';
import { homelessness } from './compare/homelessness.js';
import { costs } from './compare/costs.js';
import { jailTopic } from './compare/jail.js';

// This listener must run before the router draws a page for the new address.
addEventListener('hashchange', rememberCity);
rememberCity();

views.compare.budget = comparisonPage('budget', budget);
views.compare.crime = comparisonPage('crime', crime);
views.compare.schools = comparisonPage('schools', schools);
views.compare.homelessness = comparisonPage('homelessness', homelessness);
views.compare.costs = comparisonPage('costs', costs);
views.compare.jail = comparisonPage('jail', jailTopic);
