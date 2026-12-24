"""Skill graph: canonical skills, the ways people write them, and which ones transfer.

Row format:  Display name | category | aliases | related skills
  alias prefix "="  the match is case-sensitive            (=REST, =Excel)
  alias prefix "~"  ambiguous word: only counts next to another skill (~go, ~r)
Matching runs on tokens, not on a giant regex, so 50k postings enrich in seconds.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

_ROWS = """
Python | language | python,python3 | Pandas,NumPy,Django,Flask,FastAPI
JavaScript | language | javascript,=JS,es6,ecmascript,vanilla js | TypeScript,React,Node.js
TypeScript | language | typescript,=TS | JavaScript,React,Angular,Node.js
Java | language | java,core java,java 8,java 17 | Spring Boot,Kotlin,Scala,C#
C++ | language | c++,cpp,c++11,c++17,modern c++ | C,Rust,C#
C | language | ~=C,c programming,embedded c | C++,Rust
C# | language | c#,csharp,c sharp | .NET,Java,Unity
Go | language | golang,~=Go | Rust,Java,Kubernetes
Rust | language | ~=Rust,rust lang,rust programming | C++,Go
Kotlin | language | kotlin | Java,Android
Swift | language | ~=Swift,swiftui | iOS,Objective-C
Objective-C | language | objective c | Swift,iOS
Ruby | language | ruby | Ruby on Rails
PHP | language | php | Laravel,WordPress
Scala | language | scala | Java,Apache Spark
R | language | ~=R,r programming,rstudio,r studio,tidyverse,ggplot2 | Statistics,Python,SAS
MATLAB | language | matlab,simulink | Python,Signal Processing
Dart | language | ~dart | Flutter
Perl | language | perl | Bash
Bash | language | bash,shell scripting,shell script,shell scripts,unix shell,zsh | Linux,PowerShell
PowerShell | language | powershell | Bash
Solidity | language | solidity,smart contracts,smart contract | Blockchain,Ethereum
Haskell | language | haskell | Functional Programming
Elixir | language | elixir | Ruby on Rails
SQL | language | sql,t-sql,pl/sql,plsql,tsql | PostgreSQL,MySQL,Data Analysis
HTML | frontend | html,html5 | CSS,JavaScript
CSS | frontend | css,css3 | HTML,Tailwind CSS,Sass
React | frontend | react,react.js,reactjs,react js,react hooks | Next.js,JavaScript,TypeScript,Vue.js,React Native
Next.js | frontend | next.js,nextjs,next js | React,TypeScript,Node.js
Vue.js | frontend | vue,vue.js,vuejs,nuxt,nuxt.js,nuxtjs | React,JavaScript
Angular | frontend | angular,angularjs,angular.js | TypeScript,React,JavaScript
Svelte | frontend | svelte,sveltekit | React,JavaScript
Redux | frontend | redux,redux toolkit,zustand,mobx | React
Tailwind CSS | frontend | tailwind,tailwindcss,tailwind css | CSS,Bootstrap
Bootstrap | frontend | =Bootstrap,bootstrap 5,bootstrap css | CSS,Tailwind CSS
Sass | frontend | sass,scss | CSS
Material UI | frontend | material ui,mui,shadcn,chakra ui,shadcn/ui,radix ui | React
jQuery | frontend | jquery | JavaScript
Webpack | frontend | webpack,vite,rollup,babel | JavaScript
Three.js | frontend | three.js,threejs,webgl | JavaScript,Computer Graphics
D3.js | frontend | d3.js,=D3,d3js | JavaScript,Data Visualization
Accessibility | frontend | a11y,wcag,web accessibility,accessibility standards,accessibility guidelines | HTML
Responsive Design | frontend | responsive design,responsive web design,mobile first,responsive ui | CSS,HTML
Web Performance | frontend | web performance,core web vitals,lighthouse | JavaScript
Node.js | backend | node.js,nodejs,node js,~=Node | Express.js,JavaScript,NestJS
Express.js | backend | express.js,expressjs,~=Express | Node.js
NestJS | backend | nestjs,nest.js | Node.js,TypeScript
Django | backend | django,django rest framework,=DRF | Python,Flask,FastAPI
Flask | backend | ~=Flask | Python,Django,FastAPI
FastAPI | backend | fastapi,fast api | Python,Flask,Django
Spring Boot | backend | spring boot,springboot,spring framework,spring mvc,~=Spring,hibernate | Java,Microservices
.NET | backend | .net,dotnet,asp.net,.net core,dot net,entity framework | C#
Ruby on Rails | backend | ruby on rails,rails,=RoR | Ruby
Laravel | backend | laravel | PHP
REST APIs | backend | =REST,restful,rest api,rest apis,restful api,restful apis,restful services,api development,api design,api integration,api integrations | GraphQL,Microservices
GraphQL | backend | graphql,apollo client,apollo server | REST APIs
gRPC | backend | grpc,protobuf,protocol buffers | Microservices,REST APIs
Microservices | backend | microservices,microservice,micro services,service oriented architecture | Distributed Systems,Docker,REST APIs
Distributed Systems | backend | distributed systems,distributed system,distributed computing | Microservices,System Design
System Design | backend | system design,software architecture,systems design,scalable systems,high level design | Distributed Systems
WebSockets | backend | websocket,websockets,socket.io | Node.js
Authentication | backend | oauth,oauth2,jwt,json web token,openid connect,saml | Security
Message Queues | backend | rabbitmq,message queue,message queues,sqs,celery,pub/sub,pubsub | Apache Kafka
PostgreSQL | database | postgresql,postgres,psql | MySQL,SQL
MySQL | database | mysql,mariadb | PostgreSQL,SQL
MongoDB | database | mongodb,mongo,mongoose | NoSQL,DynamoDB
Redis | database | redis,memcached | NoSQL
SQLite | database | sqlite | SQL
SQL Server | database | sql server,mssql,ms sql | SQL
Oracle Database | database | oracle database,oracle db,oracle sql | SQL
NoSQL | database | nosql,no sql | MongoDB,DynamoDB,Cassandra
DynamoDB | database | dynamodb,dynamo db | AWS,NoSQL
Cassandra | database | cassandra | NoSQL
Elasticsearch | database | elasticsearch,elastic search,opensearch,elk stack | NoSQL
Firebase | database | firebase,firestore | Supabase,NoSQL
Supabase | database | supabase | PostgreSQL,Firebase
Prisma | database | prisma,sequelize,typeorm,sqlalchemy | SQL
Neo4j | database | neo4j,graph database,graph databases,knowledge graph,knowledge graphs | NoSQL
Vector Databases | database | vector database,vector databases,pinecone,weaviate,qdrant,faiss,chromadb,pgvector,milvus | RAG,Embeddings
AWS | cloud | aws,amazon web services,ec2,=S3,aws lambda,cloudformation | Google Cloud,Azure,Cloud Computing
Azure | cloud | azure,microsoft azure | AWS,Google Cloud
Google Cloud | cloud | gcp,google cloud,google cloud platform,bigquery,vertex ai | AWS,Azure
Cloud Computing | cloud | cloud computing,cloud infrastructure,cloud platforms,cloud services,cloud native,cloud technologies | AWS,Azure,Google Cloud
Serverless | cloud | serverless,cloud functions,cloudflare workers | AWS
Vercel | cloud | vercel,netlify,heroku | Next.js
Docker | devops | docker,containerization,docker compose,containers | Kubernetes
Kubernetes | devops | kubernetes,k8s,helm,=EKS,=GKE | Docker
Terraform | devops | terraform,infrastructure as code,=IaC,pulumi | AWS,Ansible
Ansible | devops | ansible,chef,puppet | Terraform
CI/CD | devops | ci/cd,cicd,continuous integration,continuous delivery,continuous deployment,github actions,gitlab ci,circleci | Jenkins,DevOps
Jenkins | devops | jenkins | CI/CD
DevOps | devops | devops,site reliability,=SRE | CI/CD,Docker
Linux | devops | linux,unix,ubuntu,rhel,centos | Bash
Monitoring | devops | prometheus,grafana,datadog,new relic,observability,opentelemetry,splunk | DevOps
Nginx | devops | nginx,apache http | Linux
Git | tools | git,github,gitlab,bitbucket,version control | 
Jira | tools | jira,confluence | Agile
Agile | tools | agile,scrum,kanban,sprint planning | Jira
Postman | tools | =Postman | REST APIs
Machine Learning | ml | machine learning,=ML,supervised learning,predictive modeling,predictive modelling,ml models,ml algorithms | Deep Learning,Scikit-learn,Data Science
Deep Learning | ml | deep learning,neural networks,neural network,cnn,cnns,rnn,rnns,lstm | Machine Learning,PyTorch,TensorFlow
PyTorch | ml | pytorch,torch | TensorFlow,Deep Learning
TensorFlow | ml | tensorflow,keras | PyTorch,Deep Learning
Scikit-learn | ml | scikit-learn,sklearn,scikit learn,xgboost,lightgbm | Machine Learning,Pandas
JAX | ml | =JAX | PyTorch
NLP | ml | nlp,natural language processing,spacy,nltk | LLMs,Machine Learning
Computer Vision | ml | computer vision,opencv,image processing,object detection,yolo,image segmentation | Deep Learning
LLMs | ml | llm,llms,large language model,large language models,gpt-4,gemini api,openai api,openai,anthropic api,claude api | RAG,Prompt Engineering,Generative AI,NLP
Generative AI | ml | generative ai,genai,gen ai,diffusion models,stable diffusion | LLMs
RAG | ml | =RAG,retrieval augmented generation,retrieval-augmented generation | LLMs,Vector Databases,LangChain
LangChain | ml | langchain,llamaindex,langgraph,llama index,crewai,autogen | LLMs,AI Agents
AI Agents | ml | ai agents,ai agent,agentic,agentic ai,multi agent,model context protocol,=MCP | LLMs,LangChain
Prompt Engineering | ml | prompt engineering,prompt design,prompting | LLMs
Embeddings | ml | embeddings,semantic search,vector search | Vector Databases,NLP
Fine-tuning | ml | fine-tuning,fine tuning,finetuning,lora,qlora,peft,rlhf | LLMs,PyTorch
Hugging Face | ml | hugging face,huggingface,transformers library | NLP,PyTorch
Reinforcement Learning | ml | reinforcement learning | Machine Learning
MLOps | ml | mlops,mlflow,kubeflow,sagemaker,model deployment,model serving | Machine Learning,Docker
Recommender Systems | ml | recommender systems,recommendation systems,recommendation system,recommendation engine | Machine Learning
Time Series | ml | time series,forecasting models | Statistics
Pandas | data | pandas | NumPy,Python,Data Analysis
NumPy | data | numpy,scipy | Pandas,Python
Data Analysis | data | data analysis,data analytics,exploratory data analysis,=EDA,analyzing data,analyze data,analyse data | SQL,Excel,Data Visualization
Data Science | data | data science | Machine Learning,Statistics
Data Visualization | data | data visualization,data visualisation,matplotlib,seaborn,plotly,dashboards,dashboarding,data viz | Tableau,Power BI
Statistics | data | statistics,statistical analysis,statistical modeling,statistical modelling,statistical methods,hypothesis testing,regression analysis,probability | Data Science,R
A/B Testing | data | a/b testing,a/b tests,ab testing,experimentation,split testing | Statistics
Tableau | data | tableau | Power BI,Looker
Power BI | data | power bi,powerbi,=DAX,power query | Tableau,Excel
Looker | data | looker,looker studio,metabase,google data studio | Tableau
Excel | data | =Excel,microsoft excel,ms excel,advanced excel,google sheets,pivot tables,vlookup,spreadsheets | Data Analysis,Power BI
SAS | data | =SAS,=SPSS,=Stata | R,Statistics
Apache Spark | data | apache spark,pyspark,~=Spark,databricks | Hadoop,Data Engineering
Hadoop | data | hadoop,hive,hdfs,mapreduce | Apache Spark
Apache Kafka | data | kafka,event streaming,event driven architecture,kinesis | Message Queues
Airflow | data | airflow,dagster,prefect | ETL
dbt | data | ~dbt,data build tool | SQL,ETL
Snowflake | data | =Snowflake,redshift,data warehouse,data warehousing,data warehouses | SQL,Google Cloud
ETL | data | etl,elt,data pipelines,data pipeline,data ingestion | Airflow,Data Engineering
Data Engineering | data | data engineering | ETL,Apache Spark
Data Modeling | data | data modeling,data modelling,dimensional modeling | SQL
Web Scraping | data | web scraping,web crawling,scrapy,beautifulsoup,beautiful soup | Python
Android | mobile | android,android studio,jetpack compose,android sdk | Kotlin,Java
iOS | mobile | =iOS,xcode,uikit | Swift
React Native | mobile | react native,expo | React,Flutter
Flutter | mobile | flutter | Dart,React Native
Unit Testing | testing | unit testing,unit tests,jest,junit,pytest,vitest,mocha,test driven development,=TDD | Test Automation
Test Automation | testing | test automation,automated testing,automation testing,selenium,cypress,playwright,appium | Unit Testing,QA Testing
QA Testing | testing | quality assurance,manual testing,test cases,test plans,regression testing,functional testing,=QA | Test Automation
Debugging | testing | debugging,troubleshooting | 
Data Structures & Algorithms | cs | data structures,algorithms,data structures and algorithms,=DSA,competitive programming,leetcode,codeforces | 
Object-Oriented Programming | cs | object oriented programming,object-oriented,=OOP,=OOPS,object oriented design,design patterns | Java,C++
Operating Systems | cs | operating systems,multithreading,concurrency,kernel development | Linux,C
Computer Networks | cs | computer networks,networking protocols,tcp/ip,network protocols,http,dns | Linux
Functional Programming | cs | functional programming | Haskell
Computer Graphics | cs | computer graphics,opengl,vulkan,directx,shaders | C++,Unity
Compilers | cs | compilers,compiler,llvm | C++
Parallel Computing | cs | parallel computing,parallel programming,cuda,gpu programming,=HPC,high performance computing,openmp | C++
Security | security | cybersecurity,cyber security,information security,application security,infosec,network security,cloud security | Penetration Testing,Computer Networks
Penetration Testing | security | penetration testing,pentesting,ethical hacking,burp suite,metasploit,=CTF,vulnerability assessment | Security
SIEM | security | =SIEM,incident response,threat detection,threat intelligence,security operations | Security
Cryptography | security | cryptography,encryption | Security
Blockchain | web3 | blockchain,web3,defi,cryptocurrency | Solidity,Ethereum
Ethereum | web3 | ethereum,=EVM,hardhat,foundry,ethers.js | Solidity,Blockchain
Unity | games | ~=Unity,unity3d,unity 3d,unity engine | C#,Game Development
Unreal Engine | games | unreal engine,unreal,=UE5,blueprints | C++,Game Development
Game Development | games | game development,game design,gameplay programming,godot | Unity,Unreal Engine
Embedded Systems | hardware | embedded systems,embedded software,firmware,microcontroller,microcontrollers,=RTOS,freertos,stm32,embedded | C,Arduino
Arduino | hardware | arduino,raspberry pi,esp32,=IoT,internet of things | Embedded Systems
FPGA | hardware | fpga,verilog,vhdl,systemverilog,=RTL | VLSI
VLSI | hardware | vlsi,=ASIC,cadence virtuoso,synopsys,physical design,digital design | FPGA
PCB Design | hardware | pcb design,pcb,altium,kicad,circuit design,schematic design | Electrical Engineering
Electrical Engineering | hardware | electrical engineering,power electronics,electronics,oscilloscope,analog circuits | PCB Design
Robotics | hardware | robotics,=ROS,=ROS2,motion planning,=SLAM,gazebo | Embedded Systems,Computer Vision
Control Systems | hardware | control systems,controls engineering,=PID,=PLC | MATLAB,Robotics
Signal Processing | hardware | signal processing,=DSP | MATLAB
CAD | mechanical | =CAD,solidworks,autocad,catia,fusion 360,creo,autodesk inventor,siemens nx | Mechanical Engineering
Mechanical Engineering | mechanical | mechanical engineering,mechanical design,=GD&T,thermodynamics,fluid mechanics | CAD,FEA
FEA | mechanical | finite element analysis,=FEA,ansys,=CFD,abaqus | Mechanical Engineering
Manufacturing | mechanical | manufacturing,lean manufacturing,cnc,machining,3d printing,additive manufacturing | Six Sigma
Six Sigma | mechanical | six sigma,=5S,kaizen,process improvement,continuous improvement | Manufacturing
Civil Engineering | mechanical | civil engineering,structural engineering,revit,=BIM,staad pro | CAD
Figma | design | figma,sketch app,adobe xd,=Sketch,invision | UI Design,Prototyping
UI Design | design | ui design,user interface design,ui/ux,visual design,ux/ui,ui ux,interface design,interaction design | UX Design,Figma
UX Design | design | ux design,user experience,user experience design,product design,user-centered design,human centered design,wireframing,wireframes,user flows | UI Design,User Research
User Research | design | user research,ux research,usability testing,user interviews,customer interviews | UX Design
Prototyping | design | prototyping,prototypes,rapid prototyping | Figma
Design Systems | design | design systems,design system,component library | Figma,UI Design
Graphic Design | design | graphic design,photoshop,illustrator,adobe creative suite,adobe creative cloud,indesign,canva,coreldraw,branding design | UI Design
Video Editing | design | video editing,premiere pro,after effects,final cut,davinci resolve,capcut,motion graphics,motion design | Graphic Design
3D Modeling | design | 3d modeling,3d modelling,=Blender,=Maya,cinema 4d,3ds max | Computer Graphics
Product Management | product | product management,product roadmap,product strategy,product sense,roadmapping,product requirements,=PRD,=PRDs,user stories | Agile,Market Research
Project Management | product | project management,program management,=PMP,project planning,project coordination,asana,trello,ms project | Agile
Product Analytics | product | product analytics,google analytics,mixpanel,amplitude,=GA4 | Data Analysis,A/B Testing
Stakeholder Management | product | stakeholder management,stakeholder engagement,stakeholder communication | Project Management
Business Analysis | business | business analysis,requirements gathering,business requirements,process mapping,business intelligence | Data Analysis
Market Research | business | market research,competitive analysis,competitor analysis,market analysis,industry research | Business Strategy
Business Strategy | business | business strategy,strategic planning,go-to-market,go to market,=GTM,corporate strategy,management consulting | Market Research
Business Development | sales | business development,partnerships,strategic partnerships,lead generation,prospecting,cold calling,cold outreach,outbound | Sales
Sales | sales | =Sales,inside sales,account management,b2b sales,saas sales,quota,sales development,sales cycle,sales process,sales targets,sales calls,sales meetings,sales experience,closing deals,upselling | Business Development,CRM
CRM | sales | =CRM,salesforce,hubspot,zoho crm | Sales
Customer Success | sales | customer success,customer support,customer service,technical support,zendesk,client relationship | CRM
Digital Marketing | marketing | digital marketing,performance marketing,online marketing,growth marketing,paid media,google ads,facebook ads,meta ads,ppc,paid search,=SEM | SEO,Social Media Marketing
SEO | marketing | seo,search engine optimization,ahrefs,semrush | Content Marketing,Digital Marketing
Social Media Marketing | marketing | social media marketing,social media,social media management,community management,influencer marketing | Digital Marketing,Content Marketing
Content Marketing | marketing | content marketing,content creation,content strategy,copywriting,content writing,blog writing,creative writing | SEO,Technical Writing
Email Marketing | marketing | email marketing,marketing automation,mailchimp,marketo,klaviyo | Digital Marketing
Brand Management | marketing | brand management,brand strategy,branding,brand marketing,public relations | Digital Marketing
Event Management | marketing | event management,event planning,event coordination,event marketing | Project Management
Technical Writing | writing | technical writing,technical documentation,api documentation | Content Marketing
Financial Modeling | finance | financial modeling,financial modelling,=DCF,valuation,financial models,=LBO | Financial Analysis,Excel
Financial Analysis | finance | financial analysis,financial reporting,=FP&A,financial statements,budgeting,variance analysis,financial planning | Financial Modeling,Accounting
Accounting | finance | accounting,bookkeeping,=GAAP,=IFRS,quickbooks,tally,accounts payable,accounts receivable,reconciliation,general ledger | Financial Analysis
Auditing | finance | auditing,audit,internal audit,internal controls,=SOX | Accounting
Taxation | finance | taxation,tax returns,=GST,tax compliance | Accounting
Investment Banking | finance | investment banking,private equity,venture capital,equity research,capital markets,m&a,mergers and acquisitions | Financial Modeling
Risk Management | finance | risk management,credit risk,market risk,risk analysis,=KYC,=AML | Financial Analysis
Quantitative Finance | finance | quantitative finance,quantitative research,algorithmic trading,quantitative trading,stochastic calculus,options pricing,derivatives | Statistics,Python
Bloomberg Terminal | finance | bloomberg terminal,capital iq,factset,pitchbook | Financial Analysis
Recruiting | people | recruiting,talent acquisition,sourcing candidates,technical recruiting,recruitment,candidate sourcing | Human Resources
Human Resources | people | human resources,hr operations,employee engagement,payroll,onboarding programs,people operations,hris,workday | Recruiting
Training | people | training and development,instructional design,curriculum development,learning and development | 
Supply Chain | operations | supply chain,logistics,procurement,inventory management,warehouse,strategic sourcing,vendor management | Operations
Operations | operations | operations management,business operations,process optimization,operational excellence,operational efficiency | Supply Chain
SAP | operations | =SAP,s/4hana,sap erp,=ERP,netsuite | Supply Chain
Legal Research | legal | legal research,contract review,contract drafting,contract management,legal writing,litigation,westlaw,intellectual property | Compliance
Compliance | legal | regulatory compliance,compliance,gdpr,hipaa,soc 2,iso 27001 | Legal Research
Molecular Biology | science | molecular biology,pcr,qpcr,western blot,cell culture,crispr,elisa | Laboratory Skills
Laboratory Skills | science | laboratory techniques,lab techniques,wet lab,hplc,mass spectrometry,chromatography,microscopy | Molecular Biology
Bioinformatics | science | bioinformatics,genomics,computational biology,rna-seq,sequencing data | Python,R
Chemistry | science | organic chemistry,analytical chemistry,chemical engineering,=Chemistry | Laboratory Skills
Clinical Research | science | clinical research,clinical trials,=GCP compliance,clinical data | 
Research | science | research papers,published research,literature review,peer reviewed,academic research,research experience | 
Automation | tools | zapier,make.com,n8n,workflow automation,=RPA,uipath,power automate,process automation | 
No-Code | tools | no-code,low-code,nocode,bubble.io,airtable,webflow | Automation
WordPress | tools | wordpress,shopify,woocommerce,=CMS | PHP
Microsoft Office | tools | microsoft office,ms office,office suite,microsoft 365,powerpoint,=PowerPoint,google workspace,google slides,microsoft word | Excel
Communication | soft | communication skills,verbal communication,written communication,strong communicator,public speaking,presentation skills,excellent communication,strong communication | 
Leadership | soft | leadership,team lead,mentoring,led a team,people management,team management | 
Collaboration | soft | teamwork,cross functional,cross-functional,team player | 
Problem Solving | soft | problem solving,problem-solving,analytical skills,critical thinking,analytical thinking | 
"""

TOKEN = re.compile(r"\.?[A-Za-z0-9]+(?:[.'’][A-Za-z0-9]+)*(?:\+\+|#)?")


@dataclass(slots=True)
class Skill:
    name: str
    category: str
    related: list[str] = field(default_factory=list)


@dataclass(slots=True)
class _Alias:
    tokens: tuple[str, ...]
    skill: str
    exact: tuple[str, ...] | None
    ambiguous: bool


SKILLS: dict[str, Skill] = {}
_LOOKUP: dict[str, list[_Alias]] = {}


def _load() -> None:
    for row in _ROWS.strip().splitlines():
        name, category, aliases, related = (part.strip() for part in row.split("|"))
        SKILLS[name] = Skill(name, category, [r.strip() for r in related.split(",") if r.strip()])
        for alias in {name, *aliases.split(",")} if name not in _AMBIGUOUS_NAMES else set(aliases.split(",")):
            alias = alias.strip()
            ambiguous, alias = alias.startswith("~"), alias.lstrip("~")
            exact, alias = alias.startswith("="), alias.lstrip("=")
            tokens = tuple(TOKEN.findall(alias))
            if not tokens:
                continue
            lowered = tuple(t.lower() for t in tokens)
            _LOOKUP.setdefault(lowered[0], []).append(_Alias(lowered, name, tokens if exact else None, ambiguous))
    for options in _LOOKUP.values():
        options.sort(key=lambda a: -len(a.tokens))


# Names that are ordinary English words: only their explicit aliases count.
_AMBIGUOUS_NAMES = {
    "C", "Go", "Rust", "Swift", "R", "Dart", "Express.js", "Flask", "Node.js", "Excel", "Unity", "Security", "Research",
    "Monitoring", "Training", "Operations", "Compliance", "Communication", "Leadership", "Collaboration", "Automation",
    "Snowflake", "dbt", "Sales", "Accessibility", "Statistics", "Postman", "Chemistry", "Bootstrap", "Sketch", "Debugging", "Embeddings",
}
_load()

_LIST = re.compile(r"[,/;&|()•]")
_LEADS = {"with", "in", "using", "like", "including", "and", "or", "of", "as", "via"}
_FOLLOWS = {"programming", "language", "developer", "engineer", "backend", "framework"}

SOFT = {name for name, skill in SKILLS.items() if skill.category == "soft"}
# Real but near-universal: they never make or break a match.
LOW_SIGNAL = SOFT | {"Git", "Debugging", "Microsoft Office", "Agile", "Research", "Prototyping", "Jira"}


@dataclass(slots=True)
class Mention:
    skill: str
    start: int
    end: int


def find_skills(text: str, trusted: bool = False) -> list[Mention]:
    """All skill mentions with character offsets. `trusted` = text is already a skills list."""
    tokens = [(m.group(), m.start(), m.end()) for m in TOKEN.finditer(text)]
    lowered = [t[0].lower().replace("’", "'") for t in tokens]
    found: list[tuple[int, int, _Alias]] = []
    i, n = 0, len(tokens)
    while i < n:
        hit = None
        for alias in _LOOKUP.get(lowered[i], ()):
            size = len(alias.tokens)
            if i + size <= n and (size == 1 or tuple(lowered[i : i + size]) == alias.tokens):
                if alias.exact and tuple(t[0] for t in tokens[i : i + size]) != alias.exact:
                    continue
                if size > 1 and tokens[i + size - 1][2] - tokens[i][1] > len(" ".join(alias.tokens)) + 6:
                    continue  # spans a sentence break, not a phrase
                if alias.skill == "Excel" and size == 1 and i + 1 < n and lowered[i + 1] in {"at", "in"}:
                    continue
                hit = alias
                break
        if hit:
            found.append((i, i + len(hit.tokens), hit))
            i += len(hit.tokens)
        else:
            i += 1
    sure = [(a, b) for a, b, alias in found if not alias.ambiguous]
    mentions = []
    for a, b, alias in found:
        if alias.ambiguous and not trusted:
            near = any(abs(a - y) <= 4 or abs(x - b) <= 4 for x, y in sure)
            before = text[tokens[a - 1][2] : tokens[a][1]] if a else ""
            after = text[tokens[b - 1][2] : tokens[b][1]] if b < n else ""
            previous, follows = lowered[a - 1] if a else "", lowered[b] if b < n else ""
            listed = _LIST.search(before) or _LIST.search(after) or previous in _LEADS or follows in {"and", "or"}
            if not (near and listed) and follows not in _FOLLOWS:
                continue
        mentions.append(Mention(alias.skill, tokens[a][1], tokens[b - 1][2]))
    return mentions


def extract_skills(text: str, trusted: bool = False) -> list[str]:
    return list(dict.fromkeys(m.skill for m in find_skills(text, trusted)))


@lru_cache(maxsize=4096)
def canonical(name: str) -> str:
    """Map free text typed by a person to a graph skill when one exists."""
    hits = extract_skills(name, trusted=True)
    return hits[0] if hits else name.strip()


@lru_cache(maxsize=100_000)
def transfer(have: str, want: str) -> float:
    """How far experience in `have` carries towards `want` (0..1)."""
    if have == want:
        return 1.0
    a, b = SKILLS.get(have), SKILLS.get(want)
    if not a or not b:
        return 0.0
    if want in a.related and have in b.related:
        return 0.55
    if want in a.related or have in b.related:
        return 0.4
    return 0.0


LEARN = {
    "Docker": "https://docs.docker.com/get-started/", "Kubernetes": "https://kubernetes.io/docs/tutorials/", "AWS": "https://explore.skillbuilder.aws/learn",
    "React": "https://react.dev/learn", "TypeScript": "https://www.typescriptlang.org/docs/handbook/intro.html", "Next.js": "https://nextjs.org/learn",
    "Python": "https://docs.python.org/3/tutorial/", "SQL": "https://mode.com/sql-tutorial", "PostgreSQL": "https://www.postgresql.org/docs/current/tutorial.html",
    "PyTorch": "https://pytorch.org/tutorials/beginner/basics/intro.html", "TensorFlow": "https://www.tensorflow.org/tutorials", "Machine Learning": "https://developers.google.com/machine-learning/crash-course",
    "Deep Learning": "https://course.fast.ai/", "LLMs": "https://huggingface.co/learn/llm-course", "Git": "https://learngitbranching.js.org/", "Go": "https://go.dev/tour/",
    "Rust": "https://doc.rust-lang.org/book/", "Java": "https://dev.java/learn/", "C++": "https://www.learncpp.com/", "Node.js": "https://nodejs.org/en/learn", "GraphQL": "https://graphql.org/learn/",
    "Terraform": "https://developer.hashicorp.com/terraform/tutorials", "CI/CD": "https://docs.github.com/en/actions/learn-github-actions", "Linux": "https://linuxjourney.com/",
    "Azure": "https://learn.microsoft.com/training/azure/", "Google Cloud": "https://www.cloudskillsboost.google/", "Apache Spark": "https://spark.apache.org/docs/latest/quick-start.html",
    "Tableau": "https://www.tableau.com/learn/training", "Power BI": "https://learn.microsoft.com/training/powerplatform/power-bi", "Excel": "https://support.microsoft.com/excel",
    "Figma": "https://help.figma.com/hc/en-us/categories/360002051613", "Statistics": "https://www.khanacademy.org/math/statistics-probability", "System Design": "https://github.com/donnemartin/system-design-primer",
    "MongoDB": "https://learn.mongodb.com/", "Redis": "https://redis.io/learn", "FastAPI": "https://fastapi.tiangolo.com/tutorial/", "Django": "https://docs.djangoproject.com/en/stable/intro/tutorial01/",
}


def learn_url(skill: str) -> str:
    from urllib.parse import quote_plus

    return LEARN.get(skill) or f"https://www.freecodecamp.org/news/search/?query={quote_plus(skill)}"
