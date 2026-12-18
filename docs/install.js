const $ = id => document.getElementById(id)
const workflow = $('workflow').textContent.trim() + '\n'
const repo = $('repo')
const branch = $('branch')
const statusText = $('status')

async function copyWorkflow() {
  try {
    await navigator.clipboard.writeText(workflow)
    return true
  } catch {
    $('manual').open = true
    const selection = getSelection()
    selection.selectAllChildren($('workflow'))
    statusText.textContent = 'Clipboard access is blocked. Copy the selected workflow manually.'
    return false
  }
}

$('copy').onclick = async () => {
  $('copy').textContent = await copyWorkflow() ? 'Copied' : 'Select and copy the text above'
}

repo.oninput = () => {
  repo.setCustomValidity('')
  $('branchField').hidden = true
  branch.value = ''
  branch.required = false
  statusText.textContent = ''
}

$('install').onsubmit = async event => {
  event.preventDefault()
  const slug = repo.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '').replace(/\.git$/, '')
  if (!/^[\w-]+\/[\w.-]+$/.test(slug) || /^\.+$/.test(slug.split('/')[1])) {
    repo.setCustomValidity('Enter owner/repo or a GitHub repository URL.')
    repo.reportValidity()
    return
  }

  if (!await copyWorkflow()) return
  repo.readOnly = true
  $('submit').disabled = true
  statusText.textContent = 'Workflow copied. Checking the default branch on GitHub…'
  let target = branch.value.trim()
  try {
    if (!target) {
      const response = await fetch('https://api.github.com/repos/' + slug, {
        credentials: 'omit', signal: AbortSignal.timeout(6000)
      })
      if (!response.ok) throw Error()
      target = (await response.json()).default_branch
    }
    if (!target || target.split('/').some(part => !part || /^\.+$/.test(part))) throw Error()
  } catch {
    $('branchField').hidden = false
    branch.required = true
    statusText.textContent = 'Could not detect the branch. Check the repository name or enter its default branch and try again.'
    branch.focus()
    return
  } finally {
    repo.readOnly = false
    $('submit').disabled = false
  }

  const url = new URL('https://github.com/' + slug + '/new/' + target.split('/').map(encodeURIComponent).join('/'))
  url.searchParams.set('filename', '.github/workflows/readme-snow.yml')
  url.searchParams.set('value', workflow)
  statusText.textContent = 'Workflow copied. Paste if needed and commit in GitHub.'
  location.assign(url)
}
