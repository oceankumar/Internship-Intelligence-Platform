"""Location parsing: free-text places to country codes, cities and remote scope."""

from __future__ import annotations

import re
from functools import lru_cache

COUNTRIES = {
    "IN": "India", "US": "United States", "GB": "United Kingdom", "CA": "Canada", "DE": "Germany", "FR": "France", "NL": "Netherlands", "IE": "Ireland",
    "ES": "Spain", "PT": "Portugal", "IT": "Italy", "CH": "Switzerland", "AT": "Austria", "BE": "Belgium", "SE": "Sweden", "NO": "Norway", "DK": "Denmark",
    "FI": "Finland", "PL": "Poland", "CZ": "Czechia", "RO": "Romania", "HU": "Hungary", "BG": "Bulgaria", "GR": "Greece", "RS": "Serbia", "HR": "Croatia",
    "UA": "Ukraine", "EE": "Estonia", "LT": "Lithuania", "LV": "Latvia", "LU": "Luxembourg", "SK": "Slovakia", "SI": "Slovenia", "CY": "Cyprus", "TR": "Turkey",
    "IL": "Israel", "AE": "United Arab Emirates", "SA": "Saudi Arabia", "QA": "Qatar", "EG": "Egypt", "ZA": "South Africa", "NG": "Nigeria", "KE": "Kenya",
    "GH": "Ghana", "MA": "Morocco", "SG": "Singapore", "MY": "Malaysia", "ID": "Indonesia", "TH": "Thailand", "VN": "Vietnam", "PH": "Philippines",
    "JP": "Japan", "KR": "South Korea", "CN": "China", "HK": "Hong Kong", "TW": "Taiwan", "AU": "Australia", "NZ": "New Zealand", "BR": "Brazil",
    "MX": "Mexico", "AR": "Argentina", "CL": "Chile", "CO": "Colombia", "PE": "Peru", "CR": "Costa Rica", "UY": "Uruguay", "PK": "Pakistan", "BD": "Bangladesh",
    "LK": "Sri Lanka", "NP": "Nepal", "JO": "Jordan", "LB": "Lebanon", "TN": "Tunisia", "AM": "Armenia", "GE": "Georgia", "KZ": "Kazakhstan", "IS": "Iceland", "MT": "Malta",
}
_NAMES = {name.lower(): code for code, name in COUNTRIES.items()} | {
    "usa": "US", "u.s.": "US", "u.s.a.": "US", "us": "US", "united states of america": "US", "america": "US", "uk": "GB", "u.k.": "GB", "england": "GB",
    "scotland": "GB", "wales": "GB", "great britain": "GB", "northern ireland": "GB", "czech republic": "CZ", "korea": "KR", "republic of korea": "KR",
    "uae": "AE", "holland": "NL", "the netherlands": "NL", "türkiye": "TR", "turkiye": "TR", "deutschland": "DE", "bharat": "IN", "viet nam": "VN", "españa": "ES",
}
_CITIES = {
    "IN": "bengaluru bangalore mumbai delhi new+delhi gurgaon gurugram noida hyderabad pune chennai kolkata ahmedabad jaipur chandigarh kochi indore coimbatore lucknow trivandrum thiruvananthapuram vadodara surat nagpur bhubaneswar mysore mysuru mohali goa ghaziabad faridabad karnataka maharashtra telangana tamil+nadu haryana kerala gujarat delhi+ncr ncr uttar+pradesh west+bengal navi+mumbai visakhapatnam",
    "US": "san+francisco new+york nyc sf brooklyn manhattan los+angeles seattle boston chicago austin denver atlanta miami dallas houston philadelphia phoenix san+diego san+jose palo+alto mountain+view menlo+park sunnyvale santa+clara redwood+city cupertino san+mateo oakland berkeley bellevue redmond kirkland portland salt+lake+city lehi pittsburgh minneapolis detroit ann+arbor st.+louis nashville charlotte raleigh durham washington+dc washington,+dc arlington mclean reston baltimore cambridge,+ma santa+monica irvine costa+mesa hawthorne bay+area boulder tampa orlando columbus cleveland cincinnati indianapolis kansas+city las+vegas sacramento san+antonio fremont foster+city burlingame culver+city el+segundo starbase bastrop newark jersey+city stamford remote-us",
    "GB": "london manchester edinburgh glasgow bristol birmingham leeds oxford cambridge belfast cardiff liverpool reading", "CA": "toronto vancouver montreal montréal ottawa calgary waterloo edmonton ontario quebec british+columbia kitchener mississauga",
    "DE": "berlin munich münchen hamburg frankfurt cologne köln stuttgart düsseldorf leipzig dresden karlsruhe hannover nuremberg nürnberg bonn walldorf", "FR": "paris lyon toulouse nantes bordeaux lille marseille grenoble sophia+antipolis",
    "NL": "amsterdam rotterdam utrecht eindhoven the+hague delft", "IE": "dublin cork galway limerick", "ES": "madrid barcelona valencia malaga málaga", "PT": "lisbon lisboa porto braga", "IT": "milan milano rome roma turin",
    "CH": "zurich zürich geneva lausanne basel bern", "AT": "vienna wien graz", "BE": "brussels ghent antwerp", "SE": "stockholm gothenburg malmö", "NO": "oslo", "DK": "copenhagen aarhus", "FI": "helsinki espoo", "PL": "warsaw krakow kraków wroclaw wrocław gdansk",
    "CZ": "prague brno", "RO": "bucharest cluj", "HU": "budapest", "BG": "sofia", "GR": "athens", "RS": "belgrade", "EE": "tallinn", "LT": "vilnius", "UA": "kyiv kiev lviv", "TR": "istanbul ankara", "IL": "tel+aviv tel-aviv haifa jerusalem herzliya",
    "AE": "dubai abu+dhabi", "SA": "riyadh jeddah", "QA": "doha", "EG": "cairo", "ZA": "cape+town johannesburg", "NG": "lagos", "KE": "nairobi", "SG": "singapore", "MY": "kuala+lumpur penang", "ID": "jakarta", "TH": "bangkok", "VN": "ho+chi+minh hanoi",
    "PH": "manila makati taguig cebu", "JP": "tokyo osaka kyoto", "KR": "seoul", "CN": "shanghai beijing shenzhen hangzhou guangzhou", "HK": "hong+kong", "TW": "taipei hsinchu", "AU": "sydney melbourne brisbane perth canberra adelaide", "NZ": "auckland wellington",
    "BR": "são+paulo sao+paulo rio+de+janeiro florianopolis", "MX": "mexico+city guadalajara monterrey", "AR": "buenos+aires", "CL": "santiago", "CO": "bogota bogotá medellin", "CR": "san+josé heredia", "PE": "lima", "UY": "montevideo", "PK": "karachi lahore islamabad", "BD": "dhaka", "LK": "colombo", "NP": "kathmandu",
}
CITY: dict[str, str] = {city.replace("+", " "): code for code, cities in _CITIES.items() for city in cities.split()}
_STATES = set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split())
_STATE_NAMES = "alabama alaska arizona arkansas california colorado connecticut delaware florida hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada new+hampshire new+jersey new+mexico north+carolina north+dakota ohio oklahoma oregon pennsylvania rhode+island south+carolina south+dakota tennessee texas utah vermont virginia washington west+virginia wisconsin wyoming"
CITY |= {s.replace("+", " "): "US" for s in _STATE_NAMES.split()}
ALIAS_CITY = {"bangalore": "bengaluru", "gurgaon": "gurugram", "new delhi": "delhi", "delhi ncr": "delhi", "ncr": "delhi", "nyc": "new york", "sf": "san francisco", "bay area": "san francisco", "münchen": "munich", "köln": "cologne", "zürich": "zurich", "lisboa": "lisbon", "mysore": "mysuru"}

EU = {"DE", "FR", "NL", "IE", "ES", "PT", "IT", "AT", "BE", "SE", "DK", "FI", "PL", "CZ", "RO", "HU", "BG", "GR", "HR", "EE", "LT", "LV", "LU", "SK", "SI", "CY", "MT"}
REGIONS = {
    "europe": EU | {"GB", "CH", "NO", "RS", "UA"}, "eu": EU, "emea": EU | {"GB", "CH", "NO", "IL", "AE", "SA", "ZA", "EG", "TR", "NG", "KE"},
    "apac": {"IN", "SG", "JP", "KR", "AU", "NZ", "MY", "ID", "TH", "VN", "PH", "HK", "TW", "CN"}, "asia": {"IN", "SG", "JP", "KR", "MY", "ID", "TH", "VN", "PH", "HK", "TW", "CN", "LK", "BD", "PK", "NP"},
    "latam": {"BR", "MX", "AR", "CL", "CO", "PE", "CR", "UY"}, "latin america": {"BR", "MX", "AR", "CL", "CO", "PE", "CR", "UY"}, "north america": {"US", "CA", "MX"}, "americas": {"US", "CA", "MX", "BR", "AR", "CL", "CO", "PE"},
    "middle east": {"AE", "SA", "QA", "IL", "EG", "JO", "LB"}, "africa": {"ZA", "NG", "KE", "GH", "EG", "MA", "TN"}, "south asia": {"IN", "PK", "BD", "LK", "NP"}, "southeast asia": {"SG", "MY", "ID", "TH", "VN", "PH"}, "nordics": {"SE", "NO", "DK", "FI", "IS"},
}
_WORLD = re.compile(r"\b(worldwide|anywhere( in the world)?(?! in )|globally|global remote|remote global|any location|work from anywhere)\b", re.I)
_PLACE = re.compile(
    r"(?<![\w])(" + "|".join(re.escape(k) for k in sorted([*_NAMES, *CITY, *REGIONS], key=len, reverse=True) if k not in {"us"}) + r")(?![\w])", re.I)


@lru_cache(maxsize=100_000)
def parse_location(text: str) -> tuple[tuple[str, ...], tuple[str, ...], bool]:
    """(country codes, cities, worldwide?) found in a location string."""
    countries: dict[str, None] = {}
    cities: dict[str, None] = {}
    lowered = text.lower()
    named = {_NAMES[k] for k in _NAMES if len(k) > 3 and re.search(rf"\b{re.escape(k)}\b", lowered)}
    for match in _PLACE.finditer(text):
        key = match.group(1).lower()
        if key in CITY:
            # "Cambridge, MA" and "Birmingham, AL": the US state settles which country.
            tail = re.match(r",\s*([A-Z]{2})\b", text[match.end():])
            code = "US" if tail and tail.group(1) in _STATES and CITY[key] != "IN" else CITY[key]
            if named and code not in named and len(named) == 1:
                code = next(iter(named))
            countries[code] = None
            cities[ALIAS_CITY.get(key, key)] = None
        elif key in _NAMES:
            countries[_NAMES[key]] = None
        else:
            for code in sorted(REGIONS[key]):
                countries[code] = None
    if re.search(r"\b(US|U\.S)\b", text):
        countries["US"] = None
    if not countries:
        # Indian cities were already recognised above, so a leftover ", IN" is Indiana.
        tail = re.search(r"(?:,|\s-)\s*([A-Z]{2})\b", text)
        if tail and tail.group(1) in _STATES | {"IN"}:
            countries["US"] = None
    if "GE" in countries and "US" in countries:
        del countries["GE"]  # the state, not the country
    return tuple(countries), tuple(cities), bool(_WORLD.search(text))


_WORK_AUTH = re.compile(r"(?:authori[sz]ed|eligible|eligibility|legally|right|authori[sz]ation) to (?:legally )?work in (?:the )?([A-Z][\w. ]{1,24})|(?:must|required to|need to) (?:be |currently )?(?:reside|live|based|located)[^.\n]{0,12} in (?:the )?([A-Z][\w., ]{1,30})|(?:based|located|intern|engineer|analyst|role|position|office|team) in (?:our )?(?:the )?([A-Z][\w., ]{1,30})")
_US_ONLY = re.compile(r"\b401\s?\(?k\)?|E-Verify|Fair Chance (?:Act|Ordinance)|U\.S\. citizen|protected veteran", re.I)


def infer_countries(title: str, text: str) -> tuple[tuple[str, ...], tuple[str, ...]]:
    """When the location field is empty or just says 'Remote', read it out of the posting."""
    codes, cities, _ = parse_location(title)
    if codes:
        return codes, cities
    for m in _WORK_AUTH.finditer(text):
        codes, cities, _ = parse_location(next(g for g in m.groups() if g))
        if codes and len(codes) < 4:
            return codes, cities
    return (("US",), ()) if _US_ONLY.search(text) else ((), ())


def country_code(value: str) -> str | None:
    value = value.strip()
    if value.upper() in COUNTRIES:
        return value.upper()
    return _NAMES.get(value.lower()) or (parse_location(value)[0] or (None,))[0]
