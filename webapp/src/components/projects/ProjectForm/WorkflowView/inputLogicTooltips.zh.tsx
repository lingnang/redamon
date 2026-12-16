import type { ReactNode } from 'react'

const sectionTitleStyle = { fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.05em', color: '#22c55e', marginBottom: '4px', marginTop: '10px' }
const firstSectionTitleStyle = { ...sectionTitleStyle, marginTop: 0 }
const paraStyle = { fontSize: '12px', lineHeight: '1.55', margin: '0 0 8px', color: '#e2e8f0' }
const codeStyle = { fontFamily: 'monospace', fontSize: '11px', padding: '1px 4px', borderRadius: '3px', backgroundColor: 'rgba(255,255,255,0.08)' }
const listStyle = { fontSize: '12px', lineHeight: '1.6', margin: '0 0 8px', paddingLeft: '16px', color: '#e2e8f0' }
const wrapperStyle = { maxWidth: '900px', minWidth: '720px' }
const inputTitle = '输入如何生成'
const outputTitle = '输出如何改变图谱'

const SubdomainDiscovery = (
  <div style={wrapperStyle}>
    <div style={firstSectionTitleStyle}>{inputTitle}</div>
    <p style={paraStyle}>
      输入是每个已枚举范围组的扫描根域（即 <span style={codeStyle}>*.name</span> 条目）；<strong>Domain</strong> 节点表示其可注册域名。子域名发现会以扫描根域为种子，调用多个 OSINT 来源（Subfinder、Amass、证书透明度日志、DNS 暴力枚举等），具体取决于已启用的模块。
    </p>
    <p style={paraStyle}>
      每个来源都会返回候选主机名列表。系统会合并、去重并验证候选项，确认它们确实属于扫描根域。系统还会使用 puredns 过滤通配符记录和伪造的模拟子域名。
    </p>
    <p style={paraStyle}>
      你也可以在部分侦察弹窗中粘贴自定义子域名。系统会验证它们是否在范围内（必须以项目域名结尾），然后合并到同一候选集合。
    </p>
    <div style={sectionTitleStyle}>{outputTitle}</div>
    <p style={paraStyle}>
      每个确认的子域名都会成为一个 <strong>Subdomain</strong> 节点，并通过 <span style={codeStyle}>HAS_SUBDOMAIN</span> 关系连接到其可注册域名对应的 Domain 节点。随后系统会实时解析每个子域名，并将结果扩展到图谱中：
    </p>
    <ul style={listStyle}>
      <li>每条 A/AAAA 记录都会创建一个 <strong>IP</strong> 节点，并通过 <span style={codeStyle}>RESOLVES_TO</span> 关系连接到 Subdomain（每种记录类型各一条）。</li>
      <li>系统会为 MX、NS、TXT 和 CNAME 记录创建 <strong>DNSRecord</strong> 节点，并通过 <span style={codeStyle}>HAS_DNS_RECORD</span> 关系关联。</li>
      <li>Subdomain 节点会记录解析状态（已解析／未解析／通配符）以及发现时间。</li>
      <li>启用 WHOIS 查询时，Domain 节点（可注册域名）会补充 WHOIS 数据，包括注册商、组织、国家和注册日期。</li>
    </ul>
    <p style={paraStyle}>
      已存在的节点会被复用并去重。再次运行扫描只会添加新发现的子域名，不会创建重复节点。
    </p>
    <p style={{ ...paraStyle, margin: 0 }}>
      启用 <strong>AI TXT/SPF/DKIM 提示</strong>后，系统会将捕获的 TXT 记录（包括 SPF/DKIM/DMARC）与 AI 厂商目录进行正则匹配。匹配成功后，Subdomain 会携带 <span style={codeStyle}>ai_service_hint</span> 属性记录提供商名称（anthropic、openai、huggingface、replicate、langchain、langfuse 等）。<strong>AI NS 提示</strong>是较弱的信号：当不存在更强的 TXT 提示时，若 NS 记录指向 Vercel、Netlify、Replit 或 Modal，系统会将该子域名标记为 <span style={codeStyle}>ai_service_hint=&quot;ai-hosting-candidate&quot;</span>。
    </p>
  </div>
)

const Github = (
  <div style={wrapperStyle}>
    <div style={firstSectionTitleStyle}>{inputTitle}</div>
    <p style={paraStyle}>
      唯一输入是 <strong>Domain</strong> 节点。该工具通过 GitHub API 搜索公开 GitHub 代码和文件，查找提及域名的内容，以及公司名称、常见产品名称等相关关键词。
    </p>
    <p style={paraStyle}>
      每次运行前，系统都会清除此项目之前的 GitHub 扫描数据，让新一轮扫描从干净状态开始，避免旧扫描结果被重复计入。
    </p>
    <div style={sectionTitleStyle}>{outputTitle}</div>
    <ul style={listStyle}>
      <li>每次扫描运行会生成一个 <strong>GithubHunt</strong> 节点，汇总开始时间、结束时间、扫描的仓库数和文件数，并通过 <span style={codeStyle}>HAS_GITHUB_HUNT</span> 关系连接到 Domain。</li>
      <li>每个匹配的仓库都会成为一个 <strong>GithubRepository</strong> 节点，并关联到 GithubHunt。</li>
      <li>每个有价值的文件路径都会成为一个 <strong>GithubPath</strong> 节点，并关联到对应仓库。</li>
      <li>发现结果分为两类：<strong>GithubSecret</strong>（匹配到的 API 密钥、令牌和凭据）以及 <strong>GithubSensitiveFile</strong>（配置文件、环境变量文件和备份文件）。每条发现都会关联到其父级 GithubPath。</li>
    </ul>
    <p style={{ ...paraStyle, margin: 0 }}>
      为避免多个提交产生重复噪声，发现结果会按仓库、路径和密钥类型去重。系统还会过滤高熵通用匹配项，以减少误报。
    </p>
  </div>
)

const Uncover = (
  <div style={wrapperStyle}>
    <div style={firstSectionTitleStyle}>{inputTitle}</div>
    <p style={paraStyle}>
      输入是 <strong>Domain</strong> 节点。Uncover 会使用域名作为搜索词，查询多个安全情报搜索引擎（Shodan、Censys、Fofa、ZoomEye、Quake、Hunter 等），然后汇总并去重结果。
    </p>
    <div style={sectionTitleStyle}>{outputTitle}</div>
    <ul style={listStyle}>
      <li>每个新主机名都会成为一个 <strong>Subdomain</strong> 节点，并通过 <span style={codeStyle}>HAS_SUBDOMAIN</span> 关系连接到 Domain。</li>
      <li>每个新 IP 都会成为一个 <strong>IP</strong> 节点，并可选择与其 Domain 关联。</li>
      <li>搜索引擎报告的开放端口会成为 <strong>Port</strong> 节点，并通过 <span style={codeStyle}>HAS_PORT</span> 关系连接到对应 IP。</li>
      <li>每个子域名和 IP 都会记录返回该结果的上游来源列表（例如“Shodan、Censys”），并记录原始结果数与去重后结果数。</li>
    </ul>
    <p style={{ ...paraStyle, margin: 0 }}>
      搜索引擎返回的范围外主机名不会成为 Subdomain 节点。根据项目设置，它们会被跳过，或作为 ExternalDomain 节点保存以便追溯。
    </p>
  </div>
)

const Urlscan = (
  <div style={wrapperStyle}>
    <div style={firstSectionTitleStyle}>{inputTitle}</div>
    <p style={paraStyle}>输入是 <strong>Domain</strong> 节点。URLScan 分两个阶段运行：</p>
    <ol style={listStyle}>
      <li><strong>发现阶段</strong>（HTTP 探测之前）：查询 URLScan API 中该域名的历史扫描记录，从结果中提取子域名、IP 和完整 URL。</li>
      <li><strong>信息补充阶段</strong>（HTTP 探测之后）：针对图谱中已有的每个 BaseURL 获取其 URLScan 记录（截图、服务器横幅和页面标题），并将数据附加到 BaseURL。</li>
    </ol>
    <div style={sectionTitleStyle}>{outputTitle}</div>
    <ul style={listStyle}>
      <li>范围内的新主机名会成为 <strong>Subdomain</strong> 节点；范围外主机名会作为 <strong>ExternalDomain</strong> 节点保存，以提供上下文。</li>
      <li>带查询参数的 URL 会成为 <strong>Endpoint</strong> 节点（仅当其父级 BaseURL 已存在时），并为每个查询键创建关联的 <strong>Parameter</strong> 节点。</li>
      <li>Domain 节点会补充域名年龄数据，包括域名注册时长和顶级域名年龄。</li>
      <li>每个 IP 都会根据 URLScan 数据补充国家、ASN 和 ASN 组织名称。</li>
      <li>第二阶段处理过的每个 BaseURL 都会补充截图 URL、服务器响应头和页面标题。</li>
    </ul>
    <p style={{ ...paraStyle, margin: 0 }}>
      如果第二阶段发现某个 BaseURL 已不在图谱中，会直接跳过，避免旧的 URLScan 数据重新创建已删除的节点。
    </p>
  </div>
)

export const INPUT_LOGIC_TOOLTIPS_ZH: Record<string, ReactNode> = {
  SubdomainDiscovery,
  Github,
  Uncover,
  Urlscan,
}
