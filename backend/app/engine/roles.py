"""Role families: how job titles map onto the kind of work a person asked for."""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

# id | label | group | title pattern | neighbours (id:similarity) | core skills
_ROWS = r"""
frontend | Frontend Engineer | software | front[ -]?end|\bui (developer|engineer)|react(\.?js)? (developer|engineer|intern)|web (developer|development|engineer)|angular (developer|engineer)|vue | fullstack:.8,software:.72,mobile:.45,design:.35 | JavaScript,React,TypeScript,CSS,HTML
backend | Backend Engineer | software | back[ -]?end|\bapi (developer|engineer)|(java|python|node(\.?js)?|golang|\bgo|ruby|php|\.net|django) (backend |software )?(developer|engineer|intern)|server[ -]side|distributed systems | fullstack:.8,software:.82,platform:.55,dataeng:.45 | SQL,REST APIs,Python,Java,Node.js,PostgreSQL
fullstack | Full-Stack Engineer | software | full[ -]?stack|mern|mean stack|web and mobile | frontend:.8,backend:.8,software:.88,mobile:.45 | JavaScript,React,Node.js,SQL,REST APIs
mobile | Mobile Engineer | software | \bios\b|android|mobile (app |application |software )?(developer|engineer|development|intern)|flutter|react native|\bmobile engineer | frontend:.45,fullstack:.45,software:.62 | Android,iOS,Kotlin,Swift
software | Software Engineer | software | software|engineering manager|\bsde\b|\bswe\b|\bsdet?[ -]?(i|ii|1|2)\b|programmer|application developer|member of technical staff|\bdeveloper\b|computer science|engineering intern|\bproduct engineer|founding engineer | fullstack:.88,backend:.85,frontend:.72,mobile:.6,platform:.6,ml:.45,dataeng:.5,qa:.42,embedded:.42,games:.4 | Data Structures & Algorithms,Java,Python,JavaScript,SQL,Git
ml | Machine Learning Engineer | data | machine learning|\bml\b|deep learning|\bmle\b|\bmlops\b|recommendation|perception engineer | ai:.88,datasci:.72,research:.62,cv:.8,nlp:.8,dataeng:.45,software:.42 | Machine Learning,Python,PyTorch,Deep Learning,TensorFlow
ai | AI Engineer | data | \bai\b|artificial intelligence|\bllms?\b|generative|gen ?ai|prompt engineer|agentic|applied scientist | ml:.88,datasci:.62,nlp:.82,cv:.68,research:.58,software:.48 | LLMs,Python,Machine Learning,RAG,AI Agents
nlp | NLP Engineer | data | \bnlp\b|natural language|speech (recognition|engineer|scientist)|language model | ml:.82,ai:.85,datasci:.55,research:.6 | NLP,Python,LLMs,PyTorch
cv | Computer Vision Engineer | data | computer vision|image processing|\bvision (engineer|scientist)|perception | ml:.82,ai:.72,robotics:.55,research:.55 | Computer Vision,Python,Deep Learning,PyTorch,C++
datasci | Data Scientist | data | data scien|decision scien|statistic | ml:.74,analyst:.68,ai:.6,research:.5,dataeng:.45,quant:.45 | Python,Statistics,Machine Learning,SQL,Pandas
analyst | Data Analyst | data | data analy|business intelligence|\bbi (developer|analyst|engineer)|analytics|insights analyst|reporting analyst|product analyst | datasci:.68,bizanalyst:.72,dataeng:.45,finance:.32,marketing:.25 | SQL,Excel,Data Analysis,Tableau,Power BI,Data Visualization
dataeng | Data Engineer | data | data engineer|\betl\b|data platform|analytics engineer|big data|database (administrator|engineer|developer)|\bdba\b|data warehouse | backend:.55,analyst:.45,datasci:.45,platform:.5,software:.5 | SQL,Python,ETL,Apache Spark,Airflow,Data Engineering
platform | DevOps & Platform Engineer | software | devops|site reliability|\bsre\b|platform engineer|infrastructure|cloud (engineer|architect|developer|operations)|kubernetes|systems? administrator|build engineer|release engineer | backend:.55,software:.55,security:.42,itsupport:.38,network:.5 | Linux,Docker,Kubernetes,AWS,CI/CD,Terraform
security | Security Engineer | software | security(?! (guard|officer))|cyber|penetration|infosec|threat|\bsoc analyst|cryptograph | platform:.42,network:.45,software:.38 | Security,Computer Networks,Linux,SIEM,Penetration Testing
qa | QA & Test Engineer | software | \bqa\b|quality assurance|\btest(ing)? (engineer|analyst|automation|intern|developer)|\bsdet\b|automation tester|software test|validation engineer | software:.5,backend:.35 | QA Testing,Test Automation,Unit Testing
games | Game Developer | software | game(play)? (developer|programmer|engineer|designer|design)|unity (developer|engineer)|unreal|graphics (engineer|programmer) | software:.5,threed:.45 | Game Development,Unity,C#,C++,Unreal Engine
blockchain | Blockchain Engineer | software | blockchain|web3|smart contract|solidity|crypto engineer|protocol engineer | software:.5,backend:.55 | Blockchain,Solidity,Ethereum
embedded | Embedded Engineer | hardware | embedded|firmware|\biot\b|device driver|kernel|\bbsp\b | hardware:.68,robotics:.55,software:.45,electrical:.62 | Embedded Systems,C,C++,Arduino
hardware | Hardware & VLSI Engineer | hardware | hardware|\basic\b|\bfpga\b|vlsi|\brtl\b|silicon|chip|digital design|design verification|\bpcb\b|semiconductor|analog|mixed[ -]signal | embedded:.68,electrical:.72 | FPGA,VLSI,PCB Design,Electrical Engineering
electrical | Electrical Engineer | hardware | electrical|electronics|power (systems|electronics)|avionics|\brf\b|antenna | hardware:.72,embedded:.62,robotics:.45,mechanical:.35 | Electrical Engineering,PCB Design,MATLAB
robotics | Robotics Engineer | hardware | robot|autonom|controls? engineer|mechatronic|\bgnc\b|motion planning|drone | embedded:.55,cv:.5,mechanical:.5,ml:.4,electrical:.45 | Robotics,C++,Python,Control Systems
mechanical | Mechanical Engineer | hardware | mechanical|thermal|structural (engineer|design)|manufacturing|\bcad\b|propulsion|aerospace|automotive engineer|industrial engineer|materials engineer | robotics:.45,civil:.4,electrical:.35 | CAD,Mechanical Engineering,FEA,Manufacturing
civil | Civil Engineer | hardware | civil engineer|construction|site engineer|architectural|\bbim\b|geotechnical|surveyor | mechanical:.4 | Civil Engineering,CAD
network | Network Engineer | software | network (engineer|administrator|operations|analyst)|\bnoc\b|telecom | platform:.5,itsupport:.55,security:.45 | Computer Networks,Linux
itsupport | IT Support | software | \bit (support|intern|specialist|technician|analyst|operations|administrator|helpdesk)|help ?desk|desktop support|technical support|support engineer|information technology | network:.55,platform:.38,support:.5 | Debugging,Linux,Computer Networks
solutions | Solutions Engineer | software | solutions? (engineer|architect|consultant)|sales engineer|forward deployed|implementation (engineer|consultant|specialist)|integration engineer|customer engineer|developer (relations|advocate|experience)|\bdevrel\b|technical account | software:.45,support:.45,sales:.4,backend:.38 | REST APIs,SQL,Python,Customer Success
research | Research Scientist | data | research (scientist|engineer|intern|assistant|fellow|associate)|\bscientist\b|\bphd\b|postdoc | ml:.58,ai:.55,datasci:.5,bio:.35 | Research,Python,Statistics,Machine Learning
quant | Quantitative Analyst | finance | quant|\btrader\b|trading (analyst|intern|engineer|strategist)|algorithmic trad | datasci:.45,finance:.4,software:.35 | Quantitative Finance,Python,Statistics,C++
product | Product Manager | business | product (manage|owner|intern|associate|lead|strategy|operations|specialist|analyst)|\bapm\b|\bpm intern|head of product | program:.6,bizanalyst:.5,strategy:.5,design:.32,analyst:.35 | Product Management,Product Analytics,Market Research,User Research
program | Program & Project Manager | business | (project|program(me)?|delivery) (manage|coordinat|lead|intern|analyst)|scrum master|\bpmo\b|\btpm\b | product:.6,operations:.6,bizanalyst:.45 | Project Management,Agile,Stakeholder Management
bizanalyst | Business Analyst | business | business (analy|systems|process|operations analyst)|functional consultant|\berp\b|\bsap\b|operations analyst|strategy analyst | analyst:.72,product:.5,strategy:.62,operations:.5,finance:.42 | Business Analysis,Excel,SQL,Data Analysis
strategy | Strategy & Consulting | business | strateg|consult(ant|ing)|chief of staff|founder'?s? office|corporate development|entrepreneur in residence | bizanalyst:.62,product:.45,operations:.5,finance:.45,bizdev:.45 | Business Strategy,Market Research,Excel,Financial Modeling
design | UX & Product Designer | design | (ux|ui|product|interaction|experience|visual|web|user experience|user interface) ?(/ ?ui |/ ?ux )?design|\bux\b|\bui/ux|design intern|\bdesigner\b | graphic:.62,uxresearch:.62,frontend:.32,product:.3 | Figma,UX Design,UI Design,Prototyping,User Research
uxresearch | UX Researcher | design | (ux|user|design|market) research | design:.62,product:.38,marketing:.35 | User Research,UX Design,Market Research
graphic | Graphic Designer | design | graphic|illustrat|brand design|creative (design|intern|associate)|motion (design|graphics)|\bart director | design:.6,video:.62,content:.42,threed:.42 | Graphic Design,Figma,Video Editing
video | Video & Media Producer | design | video|film|videograph|animator|animation|multimedia|media production|photograph|podcast | graphic:.62,content:.55,threed:.5 | Video Editing,Graphic Design
threed | 3D Artist | design | \b3d\b|environment artist|character artist|\bvfx\b|technical artist|level design | games:.45,graphic:.42,video:.5 | 3D Modeling,Unreal Engine,Unity
marketing | Marketing | growth | marketing|\bgrowth\b|\bseo\b|\bsem\b|brand|campaign|demand gen|public relations|communications|\bpr intern|affiliate|ecommerce|e-commerce | content:.68,social:.75,bizdev:.42,sales:.35,uxresearch:.3 | Digital Marketing,SEO,Content Marketing,Product Analytics
content | Content & Writing | growth | content|copywrit|writer|editor(ial)?\b|journalis|technical writ|blog | marketing:.65,social:.7,graphic:.35 | Content Marketing,Technical Writing,SEO
social | Social Media | growth | social media|community (manager|intern|associate|lead)|influencer | marketing:.78,content:.72 | Social Media Marketing,Content Marketing
sales | Sales | growth | \bsales\b|account (executive|manager|representative|director)|\bsdr\b|\bbdr\b|inside sales|relationship manager|revenue|territory | bizdev:.78,support:.45,marketing:.35 | Sales,CRM,Business Development
bizdev | Business Development | growth | business development|partnership|alliances|\bbd\b|go[ -]to[ -]market|\bgtm\b | sales:.76,strategy:.45,marketing:.42 | Business Development,Sales,Market Research
support | Customer Success & Support | growth | customer (success|support|service|experience|care|operations)|client (success|service|partner)|support (specialist|associate|representative|agent)|call cent | sales:.45,itsupport:.45,operations:.42 | Customer Success,CRM
finance | Finance Analyst | finance | financ|\bfp&a|treasury|investment|equity (research|analyst)|private equity|venture|valuation|\bcredit\b|\brisk (analyst|intern|manager)|underwrit|actuar|wealth|\bbanking | accounting:.7,quant:.35,bizanalyst:.42,strategy:.42 | Financial Analysis,Excel,Financial Modeling,Accounting
accounting | Accounting & Audit | finance | account(ant|ing|s (payable|receivable))|\baudit|\btax\b|bookkeep|payroll|controller | finance:.7 | Accounting,Excel,Auditing,Taxation
people | HR & Recruiting | people | \bhr\b|human resources|recruit|talent|people (operations|partner|team|intern|ops)|sourcer|campus | operations:.42 | Recruiting,Human Resources
operations | Operations | business | operations|\bops\b|supply chain|logistics|procurement|sourcing|warehouse|fulfil|inventory|buyer|planner | program:.55,bizanalyst:.48,strategy:.42,support:.38 | Operations,Supply Chain,Excel,Project Management
admin | Administration | people | administrative|executive assistant|office (manager|assistant|coordinator)|receptionist|data entry|virtual assistant|coordinator | operations:.48,people:.4,support:.4 | Microsoft Office,Excel
legal | Legal & Compliance | people | legal|counsel|attorney|paralegal|compliance|regulatory|privacy|policy|lawyer | finance:.22 | Legal Research,Compliance
bio | Life Sciences | science | biolog|biotech|chemis|clinical|pharma|laborator|\blab\b|genom|bioinformatic|toxicolog|immunolog|medical (science|affairs|writer)|formulation | research:.42,health:.4 | Molecular Biology,Laboratory Skills,Clinical Research,Bioinformatics
health | Healthcare | science | nurse|physician|therap|medical assistant|patient|\bcare (coordinator|manager)|pharmacist|dental|psycholog|health coach|caregiver | bio:.35 | Clinical Research
education | Teaching & Training | people | teach|tutor|instructor|curriculum|education|trainer|professor|academic|learning (designer|experience|and development) | content:.32,people:.3 | Training
"""


@dataclass(slots=True)
class Role:
    id: str
    label: str
    group: str
    pattern: re.Pattern[str]
    neighbours: dict[str, float]
    skills: list[str]


ROLES: dict[str, Role] = {}
for _row in _ROWS.strip().splitlines():
    # The pattern column itself contains "|", so split around the fixed outer columns.
    _id, _label, _group, _rest = _row.split(" | ", 3)
    _pattern, _near, _skills = _rest.rsplit(" | ", 2)
    ROLES[_id.strip()] = Role(
        _id.strip(), _label.strip(), _group.strip(), re.compile(_pattern.strip(), re.I),
        {k: float(v) for k, v in (n.split(":") for n in _near.strip().split(",") if n)},
        [s.strip() for s in _skills.split(",")],
    )

# Generic families only win when nothing more specific in the title does.
_GENERIC = {"software": 0.5, "ai": 0.9, "research": 0.75, "operations": 0.7, "admin": 0.45, "content": 0.85, "security": 0.95,
            "strategy": 0.75, "finance": 0.85, "design": 0.9, "education": 0.8, "marketing": 0.9, "legal": 0.85, "people": 0.95,
            "civil": 0.9, "health": 0.8, "robotics": 0.92, "hardware": 0.92, "sales": 0.95, "video": 0.8, "graphic": 0.9}

_NOISE = re.compile(r"\(.*?\)|\[.*?\]")


@lru_cache(maxsize=200_000)
def classify_title(title: str) -> tuple[tuple[str, float], ...]:
    """Role families for a title, best first, as (id, confidence)."""
    clean = _NOISE.sub(" ", title) if len(_NOISE.sub("", title).strip()) > 4 else title
    # In "Data Scientist, Marketing" the role comes first and the team after it.
    head = re.split(r"\s[-–—|:]\s|,|\s@\s", clean, maxsplit=1)[0]
    scores: dict[str, float] = {}
    in_head = False
    for role in ROLES.values():
        weight = _GENERIC.get(role.id, 1.0)
        if role.pattern.search(head):
            scores[role.id], in_head = weight, True
        elif role.pattern.search(clean):
            scores[role.id] = weight * 0.55
    if "fullstack" in scores and "frontend" in scores and not re.search(r"front[ -]?end", head, re.I):
        scores["frontend"] *= 0.7
    if in_head and (best := max(scores.values())) < 0.95:
        scores = {rid: score * 0.95 / best for rid, score in scores.items()}
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])[:4]
    return tuple((rid, round(score, 3)) for rid, score in ranked)


@lru_cache(maxsize=10_000)
def similarity(a: str, b: str) -> float:
    if a == b:
        return 1.0
    ra, rb = ROLES.get(a), ROLES.get(b)
    if not ra or not rb:
        return 0.0
    near = max(ra.neighbours.get(b, 0.0), rb.neighbours.get(a, 0.0))
    return near or (0.18 if ra.group == rb.group else 0.0)


TITLE_SUGGESTIONS = [
    "Software Engineer", "Frontend Developer", "Backend Developer", "Full Stack Developer", "Mobile App Developer", "Android Developer", "iOS Developer",
    "Data Analyst", "Data Scientist", "Data Engineer", "Machine Learning Engineer", "AI Engineer", "NLP Engineer", "Computer Vision Engineer", "Research Assistant",
    "DevOps Engineer", "Cloud Engineer", "Security Analyst", "QA Engineer", "Game Developer", "Blockchain Developer", "Embedded Engineer", "Hardware Engineer",
    "Robotics Engineer", "Electrical Engineer", "Mechanical Engineer", "Civil Engineer", "Solutions Engineer", "IT Support", "Product Manager", "Associate Product Manager",
    "Business Analyst", "Project Manager", "Strategy Consultant", "Founder's Office", "UI/UX Designer", "Product Designer", "UX Researcher", "Graphic Designer", "Video Editor",
    "Digital Marketing", "Growth Marketing", "SEO Specialist", "Content Writer", "Technical Writer", "Social Media Manager", "Sales Development Representative",
    "Business Development", "Customer Success", "Financial Analyst", "Investment Banking Analyst", "Quantitative Analyst", "Accountant", "HR Intern", "Technical Recruiter",
    "Operations Associate", "Supply Chain Analyst", "Legal Intern", "Biotech Research", "Clinical Research",
]
